import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'

/**
 * 轨道核心行为测试
 *
 * 覆盖关键路径：
 * 1. 帧秒换算在轨道初始化/播放/导出中的应用
 * 2. 播放暂停（BaseTrack 公共层）
 * 3. 导出时长（含裁剪 splitClip 与 spriteTime）
 * 4. 新轨道类型通过继承 BaseTrack 直接获得公共能力
 */

// jsdom 无 WebCodecs 实现，mock 掉 av-cliper，仅保留测试所需的合成对象结构
vi.mock('@webav/av-cliper', () => {
	class OffscreenSprite {
		clip: any
		time: { offset: number; duration: number } = { offset: 0, duration: 0 }
		rect = { x: 0, y: 0, w: 0, h: 0 }
		zIndex = 0
		constructor(clip: any) {
			this.clip = clip
		}
	}
	class ImgClip {
		frames: any
		ready: Promise<any>
		constructor(frames: any) {
			this.frames = frames
			this.ready = Promise.resolve({})
		}
	}
	class MP4Clip {}
	class AudioClip {}
	return { OffscreenSprite, ImgClip, MP4Clip, AudioClip, decodeImg: vi.fn() }
})

vi.mock('element-plus', () => ({
	ElMessage: { error: vi.fn(), success: vi.fn() }
}))

// mock 解码器，保留 splitClip 等真实实现
vi.mock('@/utils/webcodecs', async importOriginal => {
	const actual = await importOriginal<typeof import('@/utils/webcodecs')>()
	return {
		...actual,
		videoDecoder: { decode: vi.fn(), getFrame: vi.fn() },
		audioDecoder: { decode: vi.fn() },
		imageDecoder: { decode: vi.fn(), getFrame: vi.fn() }
	}
})

import { OffscreenSprite } from '@webav/av-cliper'
import { VideoTrack, AudioTrack, ImageTrack, TextTrack } from '@/classes'
import BaseTrack from '@/classes/BaseTrack'
import { splitClip, videoDecoder, audioDecoder, imageDecoder, framesToMicroseconds } from '@/utils'

/** 可记录 split 调用时间的假 clip */
function createFakeClip() {
	const clip: any = {
		split: vi.fn(async () => [clip, clip])
	}
	return clip
}

class FakeAudio {
	paused = true
	currentTime = 0
	src: string
	play = vi.fn(() => {
		this.paused = false
		return Promise.resolve()
	})
	pause = vi.fn(() => {
		this.paused = true
	})
	constructor(src: string) {
		this.src = src
	}
}

// jsdom 无 OffscreenCanvas/createImageBitmap/document.fonts，补齐文本轨道所需环境
const fake2dContext = {
	font: '',
	textBaseline: '',
	textAlign: '',
	fillStyle: '',
	strokeStyle: '',
	lineWidth: 0,
	measureText: (text: string) => ({ width: text.length * 10 }),
	beginPath: vi.fn(),
	moveTo: vi.fn(),
	arcTo: vi.fn(),
	closePath: vi.fn(),
	fill: vi.fn(),
	stroke: vi.fn(),
	fillText: vi.fn(),
	strokeText: vi.fn()
}

class FakeOffscreenCanvas {
	width: number
	height: number
	constructor(width: number, height: number) {
		this.width = width
		this.height = height
	}
	getContext() {
		return fake2dContext
	}
}

beforeAll(() => {
	vi.stubGlobal('Audio', FakeAudio)
	vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas)
	vi.stubGlobal('createImageBitmap', vi.fn(async () => ({})))
	Object.defineProperty(document, 'fonts', {
		value: { load: vi.fn(async () => []) },
		configurable: true
	})
})

const videoSource: any = {
	id: 'v1',
	name: 'demo.mp4',
	format: 'video/mp4',
	url: 'blob:v',
	width: 1920,
	height: 1080,
	duration: 10
}
const audioSource: any = { id: 'a1', name: 'bgm.wav', format: 'audio/wav', url: 'blob:a', duration: 5 }
const imageSource: any = {
	id: 'i1',
	name: 'img.png',
	format: 'image/png',
	url: 'blob:i',
	width: 800,
	height: 600
}
const textSource: any = { content: 'hello', fontSize: 40, fontFamily: 'Arial', fill: '#fff' }

describe('轨道初始化（setupTimeline 公共层）', () => {
	it('视频轨道：时长按帧率换算为帧数', () => {
		const track = new VideoTrack(videoSource, 10)
		expect(track.frameCount).toBe(300) // 10s * 30fps
		expect(track.start).toBe(10)
		expect(track.end).toBe(310)
	})

	it('音频轨道：时长按帧率换算为帧数', () => {
		const track = new AudioTrack(audioSource, 20)
		expect(track.frameCount).toBe(150) // 5s * 30fps
		expect(track.start).toBe(20)
		expect(track.end).toBe(170)
	})

	it('图片轨道：默认 120 帧', () => {
		const track = new ImageTrack(imageSource, 5)
		expect(track.frameCount).toBe(120)
		expect(track.start).toBe(5)
		expect(track.end).toBe(125)
	})

	it('文本轨道：默认 180 帧', () => {
		const track = new TextTrack(textSource, 0)
		expect(track.frameCount).toBe(180)
		expect(track.start).toBe(0)
		expect(track.end).toBe(180)
	})
})

describe('播放暂停（BaseTrack 公共层）', () => {
	it('play 按帧换算定位音频播放位置', () => {
		const track = new VideoTrack(videoSource, 0)
		track.play(90)
		const audio = track.audio as unknown as FakeAudio
		expect(audio).toBeTruthy()
		expect(audio.src).toBe(videoSource.url)
		expect(audio.currentTime).toBe(3) // (90 - 0 - 0) / 30
		expect(audio.play).toHaveBeenCalledTimes(1)
		expect(audio.paused).toBe(false)
	})

	it('播放中重复 play 不重新定位', () => {
		const track = new AudioTrack(audioSource, 30)
		track.play(60)
		track.play(90)
		const audio = track.audio as unknown as FakeAudio
		expect(audio.play).toHaveBeenCalledTimes(1)
		expect(audio.currentTime).toBe(1) // (60 - 30 - 0) / 30
	})

	it('play 换算包含左侧裁剪 offsetL', () => {
		const track = new AudioTrack(audioSource, 30)
		track.offsetL = 15
		track.play(75)
		const audio = track.audio as unknown as FakeAudio
		expect(audio.currentTime).toBeCloseTo((75 - 30 - 15) / 30)
	})

	it('pause 仅在播放中生效', () => {
		const track = new VideoTrack(videoSource, 0)
		track.pause() // 未播放时不应创建 audio 也不报错
		expect(track.audio).toBeNull()
		track.play(30)
		track.pause()
		const audio = track.audio as unknown as FakeAudio
		expect(audio.pause).toHaveBeenCalledTimes(1)
		expect(audio.paused).toBe(true)
		track.pause() // 已暂停再 pause 不重复调用
		expect(audio.pause).toHaveBeenCalledTimes(1)
	})
})

describe('resize 等高等宽适配（唯一入口）', () => {
	it('按容器等比缩小', () => {
		const track = new ImageTrack(imageSource, 0) // 800x600
		track.resize({ width: 400, height: 400 })
		expect(track.width).toBe(400)
		expect(track.height).toBe(300)
	})

	it('宽高分别超限时取最小缩放', () => {
		const track = new VideoTrack(videoSource, 0) // 1920x1080
		track.resize({ width: 960, height: 540 })
		expect(track.width).toBe(960)
		expect(track.height).toBe(540)
	})

	it('容器更大时不放大', () => {
		const track = new ImageTrack(imageSource, 0)
		track.resize({ width: 5000, height: 5000 })
		expect(track.width).toBe(800)
		expect(track.height).toBe(600)
	})
})

describe('splitClip 裁剪换算', () => {
	it('无裁剪时原样返回，不调用 split', async () => {
		const clip = createFakeClip()
		const result = await splitClip(clip, { offsetL: 0, offsetR: 0, frameCount: 100 })
		expect(result).toBe(clip)
		expect(clip.split).not.toHaveBeenCalled()
	})

	it('左右裁剪按帧率换算为微秒裁剪点', async () => {
		const clip = createFakeClip()
		await splitClip(clip, { offsetL: 10, offsetR: 5, frameCount: 100 })
		expect(clip.split).toHaveBeenNthCalledWith(1, framesToMicroseconds(10))
		expect(clip.split).toHaveBeenNthCalledWith(2, framesToMicroseconds(100 - 5 - 10))
	})
})

describe('combine 导出时长（含裁剪）', () => {
	beforeEach(() => {
		;(videoDecoder.decode as any).mockResolvedValue(createFakeClip())
		;(audioDecoder.decode as any).mockResolvedValue(createFakeClip())
		;(imageDecoder.decode as any).mockResolvedValue(['frame'])
	})

	it('视频轨道：时间为轨道区间（end - start）', async () => {
		const track = new VideoTrack(videoSource, 0)
		// 模拟裁剪：右裁剪 180 帧，轨道只保留前 120 帧
		track.offsetR = 180
		track.end = 120
		const spr: any = await track.combine({ width: 1920, height: 1080 }, 1)
		expect(spr.time.offset).toBe(0)
		expect(spr.time.duration).toBeCloseTo(framesToMicroseconds(120))
	})

	it('视频轨道：左裁剪后 offset 按 start 换算', async () => {
		const track = new VideoTrack(videoSource, 60)
		track.offsetL = 60
		track.end = 180
		const spr: any = await track.combine({ width: 1920, height: 1080 }, 1)
		expect(spr.time.offset).toBeCloseTo(framesToMicroseconds(60))
		expect(spr.time.duration).toBeCloseTo(framesToMicroseconds(120))
	})

	it('视频轨道：rect 按输出比例缩放', async () => {
		const track = new VideoTrack(videoSource, 0)
		const spr: any = await track.combine({ width: 1920, height: 1080 }, 2)
		expect(spr.rect.w).toBe(1920 * 2)
		expect(spr.rect.h).toBe(1080 * 2)
		expect(spr.rect.x).toBe(track.getDrawX(1920) * 2)
		expect(spr.rect.y).toBe(track.getDrawY(1080) * 2)
	})

	it('音频轨道：时间为轨道区间（end - start）', async () => {
		const track = new AudioTrack(audioSource, 30)
		track.end = 130 // 模拟右侧裁剪
		const spr: any = await track.combine()
		expect(spr.time.offset).toBeCloseTo(framesToMicroseconds(30))
		expect(spr.time.duration).toBeCloseTo(framesToMicroseconds(100))
	})

	it('图片轨道：时间为 frameCount', async () => {
		const track = new ImageTrack(imageSource, 10)
		const spr: any = await track.combine({ width: 1920, height: 1080 }, 1)
		expect(spr.time.offset).toBeCloseTo(framesToMicroseconds(10))
		expect(spr.time.duration).toBeCloseTo(framesToMicroseconds(120))
		expect(spr.rect.w).toBe(800)
		expect(spr.rect.h).toBe(600)
	})

	it('文本轨道：时间为 frameCount，playerSize 缺省时不设坐标', async () => {
		const track = new TextTrack(textSource, 15)
		const spr: any = await track.combine()
		expect(spr.time.offset).toBeCloseTo(framesToMicroseconds(15))
		expect(spr.time.duration).toBeCloseTo(framesToMicroseconds(180))
		expect(spr.rect.x).toBe(0)
		expect(spr.rect.y).toBe(0)
		expect(spr.rect.w).toBe(track.drawWidth)
		expect(spr.rect.h).toBe(track.drawHeight)
	})
})

describe('新轨道类型走公共层', () => {
	// 模拟一种新轨道类型：仅实现差异化的 draw/combine 主体，
	// 播放暂停、时间初始化、导出时间/位置装配全部复用 BaseTrack
	class GifTrack extends BaseTrack {
		constructor(source: any, cutFrame: number) {
			super('image', source.name)
			this.source = source
			this.format = source.format
			this.width = source.width
			this.height = source.height
			this.setupTimeline(90, cutFrame)
		}
		async draw() {}
		async combine() {
			const spr = new OffscreenSprite({} as any)
			spr.time = this.spriteTime(this.frameCount)
			this.applySpriteRect(spr, { width: 1920, height: 1080 }, 1)
			return spr
		}
	}

	const gifSource = { id: 'g1', name: 'demo.gif', format: 'image/gif', url: 'blob:g', width: 400, height: 300 }

	it('通过 setupTimeline 初始化轨道信息', () => {
		const track = new GifTrack(gifSource, 10)
		expect(track.frameCount).toBe(90)
		expect(track.start).toBe(10)
		expect(track.end).toBe(100)
	})

	it('直接继承播放暂停与帧秒换算', () => {
		const track = new GifTrack(gifSource, 10)
		track.play(40)
		const audio = track.audio as unknown as FakeAudio
		expect(audio.src).toBe(gifSource.url)
		expect(audio.currentTime).toBe(1) // (40 - 10 - 0) / 30
		track.pause()
		expect(audio.paused).toBe(true)
	})

	it('导出时间与位置装配复用公共层', async () => {
		const track = new GifTrack(gifSource, 10)
		const spr: any = await track.combine()
		expect(spr.time.offset).toBeCloseTo(framesToMicroseconds(10))
		expect(spr.time.duration).toBeCloseTo(framesToMicroseconds(90))
		expect(spr.rect.w).toBe(400)
		expect(spr.rect.h).toBe(300)
		expect(spr.rect.x).toBe(track.getDrawX(1920))
		expect(spr.rect.y).toBe(track.getDrawY(1080))
	})

	it('等高等宽适配复用公共层', () => {
		const track = new GifTrack(gifSource, 0)
		track.resize({ width: 200, height: 200 })
		expect(track.width).toBe(200)
		expect(track.height).toBe(150)
	})
})
