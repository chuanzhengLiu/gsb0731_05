import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'

// 桩掉重型/浏览器依赖：只验证四种轨道构造与导出装配的行为一致性。
// vi.mock 会被提升到文件顶部，用 vi.hoisted 承载工厂里需要引用的变量。
const hoisted = vi.hoisted(() => ({
	offscreenSprites: [] as any[],
	splitClipMock: vi.fn(async (source: any) => source)
}))

vi.mock('@webav/av-cliper', () => {
	class OffscreenSprite {
		time = { offset: 0, duration: 0 }
		rect = { x: 0, y: 0, w: 0, h: 0 }
		clip: any
		constructor(clip: any) {
			this.clip = clip
			hoisted.offscreenSprites.push(this)
		}
	}
	class ImgClip {
		ready = Promise.resolve()
		constructor(public src: any) {}
	}
	class AudioClip {}
	class MP4Clip {}
	return { OffscreenSprite, ImgClip, AudioClip, MP4Clip, decodeImg: vi.fn() }
})

// 解码器/裁剪：combine 里调用，返回可辨识的假 clip
vi.mock('@/utils', async () => {
	const frame = await import('@/utils/frame')
	return {
		...frame,
		videoDecoder: { decode: vi.fn(async () => ({ kind: 'mp4' })) },
		audioDecoder: { decode: vi.fn(async () => ({ kind: 'audio' })) },
		imageDecoder: { decode: vi.fn(async () => [{ kind: 'imgframe' }]) },
		splitClip: hoisted.splitClipMock,
		// TextTrack 构造期会调用 getTextRect
		getTextRect: vi.fn(() => ({ width: 120, height: 48, lineHeight: 20, lines: ['t'] }))
	}
})

import { VideoTrack } from '@/classes/VideoTrack'
import { AudioTrack } from '@/classes/AudioTrack'
import { ImageTrack } from '@/classes/ImageTrack'
import { TextTrack } from '@/classes/TextTrack'
import { setFps } from '@/utils/frame'

const splitClipMock = hoisted.splitClipMock

beforeEach(() => {
	hoisted.offscreenSprites.length = 0
	splitClipMock.mockClear()
	// TextTrack.combine 用到 OffscreenCanvas / createImageBitmap
	// @ts-expect-error 测试注入
	globalThis.OffscreenCanvas = class {
		constructor(
			public width: number,
			public height: number
		) {}
		getContext() {
			return {
				font: '',
				textBaseline: '',
				textAlign: '',
				measureText: () => ({ width: 10 }),
				fillText: vi.fn(),
				strokeText: vi.fn(),
				beginPath: vi.fn(),
				moveTo: vi.fn(),
				arcTo: vi.fn(),
				closePath: vi.fn(),
				fill: vi.fn(),
				stroke: vi.fn()
			}
		}
	}
	// @ts-expect-error 测试注入
	globalThis.createImageBitmap = vi.fn(async () => ({}))
	// document.fonts.load 供 TextTrack.draw 使用
	if (!(globalThis as any).document) {
		;(globalThis as any).document = {}
	}
	;(globalThis as any).document.fonts = { load: vi.fn(async () => {}) }
})

afterEach(() => {
	setFps(30)
	vi.restoreAllMocks()
})

const videoSource = {
	id: 'v1',
	url: 'blob:v',
	name: 'clip',
	format: 'mp4',
	duration: 10, // 秒
	width: 1920,
	height: 1080
}
const audioSource = { id: 'a1', url: 'blob:a', name: 'song', format: 'mp3', duration: 4 }
const imageSource = { id: 'i1', url: 'blob:i', name: 'pic', format: 'png', width: 800, height: 600 }
const textSource = {
	content: 'hello',
	fill: '#fff',
	fontSize: 40,
	fontFamily: 'Arial',
	name: 'text'
}

describe('四种轨道构造：frameCount 语义', () => {
	it('视频：frameCount = duration * fps', () => {
		const t = new VideoTrack(videoSource, 0)
		expect(t.type).toBe('video')
		expect(t.frameCount).toBe(300) // 10s * 30
		expect(t.end).toBe(300)
	})

	it('音频：frameCount = duration * fps', () => {
		const t = new AudioTrack(audioSource, 15)
		expect(t.type).toBe('audio')
		expect(t.frameCount).toBe(120) // 4s * 30
		expect(t.start).toBe(15)
		expect(t.end).toBe(135)
	})

	it('图片：固定 120 帧', () => {
		const t = new ImageTrack(imageSource, 5)
		expect(t.type).toBe('image')
		expect(t.frameCount).toBe(120)
		expect(t.end).toBe(125)
	})

	it('文本：固定 180 帧', () => {
		const t = new TextTrack(textSource, 0)
		expect(t.type).toBe('text')
		expect(t.frameCount).toBe(180)
		expect(t.end).toBe(180)
	})

	it('25fps 下视频/音频 frameCount 随帧率变化', () => {
		setFps(25)
		expect(new VideoTrack(videoSource, 0).frameCount).toBe(250) // 10s * 25
		expect(new AudioTrack(audioSource, 0).frameCount).toBe(100) // 4s * 25
	})
})

describe('VideoTrack.split：裁剪帧记账', () => {
	it('分割后原轨道设置 end/offsetR，新轨道设置 start/offsetL', () => {
		const t = new VideoTrack(videoSource, 0) // start=0 end=300 frameCount=300
		const copy = t.split(100)
		// 原轨道被截断到 100
		expect(t.end).toBe(100)
		expect(t.offsetR).toBe(200) // 300 + 0 - 100
		// 新轨道承接后半段
		expect(copy.start).toBe(100)
		expect(copy.offsetL).toBe(100) // 100 - 0
		expect(copy.frameCount).toBe(300)
	})
})

describe('新轨道走公共层：combine 通过 BaseTrack 装配', () => {
	it('视频 combine：时长=end-start，含裁剪时通过 splitClip', async () => {
		const t = new VideoTrack(videoSource, 30) // start=30 end=330
		t.offsetL = 10
		t.offsetR = 20
		const spr = await t.combine({ width: 1920, height: 1080 }, 1)
		// splitClip 收到裁剪参数
		expect(splitClipMock).toHaveBeenCalledWith(expect.anything(), {
			offsetL: 10,
			offsetR: 20,
			frameCount: 300
		})
		// 导出时间：offset=start(30)=1e6, duration=(330-30)=300帧=1e7
		expect(spr.time.offset).toBeCloseTo(1_000_000, 3)
		expect(spr.time.duration).toBeCloseTo(10_000_000, 3)
	})

	it('图片 combine：duration=frameCount，设置 rect', async () => {
		const t = new ImageTrack(imageSource, 60) // start=60 frameCount=120
		const spr = await t.combine({ width: 1000, height: 1000 }, 1)
		expect(spr.time.offset).toBeCloseTo(frame2μs(60), 3)
		expect(spr.time.duration).toBeCloseTo(frame2μs(120), 3)
		expect(spr.rect.w).toBeGreaterThan(0)
	})

	it('音频 combine：duration=end-start，通过公共层', async () => {
		const t = new AudioTrack(audioSource, 0) // frameCount=120 end=120
		const spr = await t.combine()
		expect(spr.time.offset).toBe(0)
		expect(spr.time.duration).toBeCloseTo(frame2μs(120), 3)
	})

	it('文本 combine：duration=frameCount', async () => {
		const t = new TextTrack(textSource, 0) // frameCount=180
		const spr = await t.combine({ width: 500, height: 500 }, 1)
		expect(spr.time.duration).toBeCloseTo(frame2μs(180), 3)
	})

	it('导出时长随帧率变化：25fps 下视频 combine', async () => {
		setFps(25)
		const t = new VideoTrack(videoSource, 0) // frameCount=250 end=250
		const spr = await t.combine({ width: 1920, height: 1080 }, 1)
		// 250 帧 @25fps = 10s
		expect(spr.time.duration).toBeCloseTo(10_000_000, 3)
	})
})

// 便捷换算（与被测帧率保持一致）
function frame2μs(frame: number) {
	return frame * (1e6 / 30)
}
