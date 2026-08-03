import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { VideoTrack } from '@/classes/VideoTrack'
import { AudioTrack } from '@/classes/AudioTrack'
import { ImageTrack } from '@/classes/ImageTrack'
import { TextTrack } from '@/classes/TextTrack'
import BaseTrack from '@/classes/BaseTrack'
import { setFps, DEFAULT_FPS, secondToFrame } from '@/constants/track'
import type { VideoSource, AudioSource, ImageSource, TextSource, Size } from '@/types'

vi.mock('@/utils', () => ({
	videoDecoder: {
		decode: vi.fn(),
		getFrame: vi.fn()
	},
	audioDecoder: {
		decode: vi.fn()
	},
	imageDecoder: {
		decode: vi.fn(),
		getFrame: vi.fn()
	},
	splitClip: vi.fn(),
	getTextRect: vi.fn(({ text, fontSize = 40 }: { text: string; fontSize?: number }) => ({
		width: Math.max(text.length, 1) * fontSize * 0.6,
		height: fontSize * 1.2,
		lineHeight: fontSize * 1.2,
		lines: text.split('\n')
	}))
}))

vi.mock('@webav/av-cliper', () => {
	class MockOffscreenSprite {
		time = { offset: 0, duration: 0 }
		rect = { x: 0, y: 0, w: 0, h: 0 }
		zIndex = 0
		constructor(public clip: any) {}
	}
	return {
		OffscreenSprite: MockOffscreenSprite,
		AudioClip: class {},
		MP4Clip: class {},
		ImgClip: class MockImgClip {
			ready = Promise.resolve()
			constructor(public frames: any) {}
		},
		Combinator: class {}
	}
})

import { videoDecoder, audioDecoder, imageDecoder, splitClip } from '@/utils'

function makeVideoSource(overrides: Partial<VideoSource> = {}): VideoSource {
	return {
		id: 'vid-1',
		url: 'http://example.com/v.mp4',
		name: 'test-video',
		format: 'video/mp4',
		duration: 10,
		width: 1920,
		height: 1080,
		...overrides
	}
}

function makeAudioSource(overrides: Partial<AudioSource> = {}): AudioSource {
	return {
		id: 'aud-1',
		url: 'http://example.com/a.mp3',
		name: 'test-audio',
		format: 'audio/mp3',
		duration: 10,
		...overrides
	}
}

function makeImageSource(overrides: Partial<ImageSource> = {}): ImageSource {
	return {
		id: 'img-1',
		url: 'http://example.com/i.png',
		name: 'test-image',
		format: 'image/png',
		width: 800,
		height: 600,
		...overrides
	}
}

function makeTextSource(overrides: Partial<TextSource> = {}): TextSource {
	return {
		content: 'Hello',
		fill: '#000',
		fontSize: 40,
		fontFamily: 'sans-serif',
		name: 'text',
		...overrides
	}
}

describe('VideoTrack', () => {
	beforeEach(() => {
		setFps(DEFAULT_FPS)
		vi.clearAllMocks()
	})

	afterEach(() => {
		setFps(DEFAULT_FPS)
	})

	it('构造时 frameCount = duration * fps', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		expect(track.frameCount).toBe(300)
		expect(track.start).toBe(0)
		expect(track.end).toBe(300)
	})

	it('cutFrame 设置 start', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 50)
		expect(track.start).toBe(50)
		expect(track.end).toBe(350)
	})

	it('25fps 下 frameCount = duration * 25', () => {
		setFps(25)
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		expect(track.frameCount).toBe(250)
	})

	it('split: 分割后两段帧范围正确', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		const copy = track.split(150)
		expect(track.end).toBe(150)
		expect(track.offsetR).toBe(150)
		expect(copy.start).toBe(150)
		expect(copy.offsetL).toBe(150)
		expect(copy.frameCount).toBe(300)
	})

	it('combine: 生成 OffscreenSprite 并设置时间和位置', async () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		track.width = 1920
		track.height = 1080
		const mockClip = { __mock: true }
		vi.mocked(videoDecoder.decode).mockResolvedValue(mockClip as any)
		vi.mocked(splitClip).mockResolvedValue(mockClip as any)

		const playerSize: Size = { width: 1920, height: 1080 }
		const spr = await track.combine(playerSize, 1)

		expect(splitClip).toHaveBeenCalledWith(mockClip, {
			offsetL: 0,
			offsetR: 0,
			frameCount: 300
		})
		expect(spr.time.offset).toBe(0)
		expect(spr.time.duration).toBeCloseTo(300 * (1e6 / 30), 1)
	})

	it('combine: 带裁剪时 splitClip 收到 offsetL/offsetR', async () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 10)
		track.offsetL = 30
		track.offsetR = 20
		const mockClip = {}
		vi.mocked(videoDecoder.decode).mockResolvedValue(mockClip as any)
		vi.mocked(splitClip).mockResolvedValue(mockClip as any)

		await track.combine({ width: 1920, height: 1080 }, 1)

		expect(splitClip).toHaveBeenCalledWith(
			mockClip,
			expect.objectContaining({ offsetL: 30, offsetR: 20, frameCount: 300 })
		)
	})

	it('combine: 25fps 下 duration 按 25fps 计算微秒', async () => {
		setFps(25)
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		const mockClip = {}
		vi.mocked(videoDecoder.decode).mockResolvedValue(mockClip as any)
		vi.mocked(splitClip).mockResolvedValue(mockClip as any)

		const spr = await track.combine({ width: 1920, height: 1080 }, 1)
		// 250帧 / 25fps = 10秒 = 10,000,000μs
		expect(spr.time.duration).toBe(10_000_000)
	})

	it('combine: clip 为 null 时抛错', async () => {
		const track = new VideoTrack(makeVideoSource(), 0)
		vi.mocked(videoDecoder.decode).mockResolvedValue({} as any)
		vi.mocked(splitClip).mockResolvedValue(null as any)
		await expect(track.combine({ width: 1920, height: 1080 }, 1)).rejects.toThrow(
			'clip is not ready'
		)
	})

	it('继承 BaseTrack 的 play/pause', () => {
		const track = new VideoTrack(makeVideoSource(), 0)
		expect(track.play).toBeDefined()
		expect(track.pause).toBeDefined()
		expect(track.play).toBe(BaseTrack.prototype.play)
		expect(track.pause).toBe(BaseTrack.prototype.pause)
	})
})

describe('AudioTrack', () => {
	beforeEach(() => {
		setFps(DEFAULT_FPS)
		vi.clearAllMocks()
	})

	afterEach(() => {
		setFps(DEFAULT_FPS)
	})

	it('构造时 frameCount = duration * fps', () => {
		const track = new AudioTrack(makeAudioSource({ duration: 5 }), 0)
		expect(track.frameCount).toBe(150)
	})

	it('combine: 生成 sprite 并设置时间', async () => {
		const track = new AudioTrack(makeAudioSource({ duration: 5 }), 10)
		const mockClip = {}
		vi.mocked(audioDecoder.decode).mockResolvedValue(mockClip as any)
		vi.mocked(splitClip).mockResolvedValue(mockClip as any)

		const spr = await track.combine()

		expect(splitClip).toHaveBeenCalledWith(mockClip, {
			offsetL: 0,
			offsetR: 0,
			frameCount: 150
		})
		// start=10帧, duration=150帧
		expect(spr.time.offset).toBeCloseTo(10 * (1e6 / 30), 1)
		expect(spr.time.duration).toBeCloseTo(150 * (1e6 / 30), 1)
	})

	it('combine: 25fps 下时间正确', async () => {
		setFps(25)
		const track = new AudioTrack(makeAudioSource({ duration: 4 }), 0)
		const mockClip = {}
		vi.mocked(audioDecoder.decode).mockResolvedValue(mockClip as any)
		vi.mocked(splitClip).mockResolvedValue(mockClip as any)

		const spr = await track.combine()
		// 100帧 / 25fps = 4秒
		expect(spr.time.duration).toBe(4_000_000)
	})

	it('draw 返回 resolved promise', async () => {
		const track = new AudioTrack(makeAudioSource(), 0)
		await expect(track.draw()).resolves.toBeUndefined()
	})

	it('继承 BaseTrack 的 play/pause', () => {
		const track = new AudioTrack(makeAudioSource(), 0)
		expect(track.play).toBe(BaseTrack.prototype.play)
		expect(track.pause).toBe(BaseTrack.prototype.pause)
	})
})

describe('ImageTrack', () => {
	beforeEach(() => {
		setFps(DEFAULT_FPS)
	})

	afterEach(() => {
		setFps(DEFAULT_FPS)
	})

	it('默认 frameCount = 120 (4秒)', () => {
		const track = new ImageTrack(makeImageSource(), 0)
		expect(track.frameCount).toBe(120)
		expect(track.end).toBe(120)
	})

	it('combine 使用 frameCount 作为 duration（非 end-start）', async () => {
		const track = new ImageTrack(makeImageSource(), 10)
		track.width = 800
		track.height = 600
		vi.mocked(imageDecoder.decode).mockResolvedValue([{}] as any)
		const playerSize: Size = { width: 800, height: 600 }
		const spr = await track.combine(playerSize, 1)
		// duration should be frameCount=120, not end-start=110
		expect(spr.time.duration).toBeCloseTo(120 * (1e6 / 30), 1)
		expect(spr.time.offset).toBeCloseTo(10 * (1e6 / 30), 1)
	})
})

describe('TextTrack', () => {
	beforeEach(() => {
		setFps(DEFAULT_FPS)
	})

	afterEach(() => {
		setFps(DEFAULT_FPS)
	})

	it('默认 frameCount = 180 (6秒)', () => {
		const track = new TextTrack(makeTextSource(), 0)
		expect(track.frameCount).toBe(180)
	})

	it('内容变更后重新计算尺寸', () => {
		const track = new TextTrack(makeTextSource({ content: 'Hi' }), 0)
		const w1 = track.width
		track.content = 'Hello World Longer Text'
		expect(track.width).toBeGreaterThanOrEqual(w1)
	})

	it('继承 BaseTrack 的方法', () => {
		const track = new TextTrack(makeTextSource(), 0)
		expect(track.play).toBe(BaseTrack.prototype.play)
		expect(track.pause).toBe(BaseTrack.prototype.pause)
		expect(track.setSpriteTime).toBe(BaseTrack.prototype.setSpriteTime)
		expect(track.resize).toBe(BaseTrack.prototype.resize)
	})
})

describe('新轨道走公共层', () => {
	class CustomTrack extends BaseTrack {
		combineCalled = false
		constructor(source: { url: string; name: string }, cutFrame: number) {
			super('video' as any, source.name)
			this.source = source
			this.frameCount = secondToFrame(5)
			this.start = cutFrame
			this.end = this.start + this.frameCount
		}
		async draw() {
			return Promise.resolve()
		}
		async combine(playerSize: Size, outputRatio: number) {
			this.combineCalled = true
			const spr = {
				time: { offset: 0, duration: 0 },
				rect: { x: 0, y: 0, w: 0, h: 0 }
			}
			this.setSpriteTime(spr as any)
			this.setSpriteRect(spr as any, playerSize, outputRatio)
			return spr
		}
	}

	beforeEach(() => {
		setFps(DEFAULT_FPS)
	})

	afterEach(() => {
		setFps(DEFAULT_FPS)
	})

	it('新轨道自动获得 play/pause', () => {
		const track = new CustomTrack({ url: 'http://x.com/c.mp4', name: 'custom' }, 0)
		expect(track.play).toBe(BaseTrack.prototype.play)
		expect(track.pause).toBe(BaseTrack.prototype.pause)
	})

	it('新轨道自动获得 setSpriteTime/setSpriteRect', () => {
		const track = new CustomTrack({ url: 'http://x.com/c.mp4', name: 'custom' }, 0)
		expect(track.setSpriteTime).toBe(BaseTrack.prototype.setSpriteTime)
		expect(track.setSpriteRect).toBe(BaseTrack.prototype.setSpriteRect)
	})

	it('新轨道 combine 调用公共方法设置时间', async () => {
		const track = new CustomTrack({ url: 'http://x.com/c.mp4', name: 'custom' }, 20)
		const spr = await track.combine({ width: 1920, height: 1080 }, 1)
		expect(track.combineCalled).toBe(true)
		// start=20, duration=end-start=150 (5秒*30fps)
		expect(spr.time.offset).toBeCloseTo(20 * (1e6 / 30), 1)
		expect(spr.time.duration).toBeCloseTo(150 * (1e6 / 30), 1)
	})

	it('新轨道 resize 使用公共 containFit 逻辑', () => {
		const track = new CustomTrack({ url: 'http://x.com/c.mp4', name: 'custom' }, 0)
		track.width = 3840
		track.height = 2160
		track.resize({ width: 1920, height: 1080 })
		expect(track.width).toBe(1920)
		expect(track.height).toBe(1080)
	})

	it('新轨道 25fps 下 combine 时间正确', async () => {
		setFps(25)
		const track = new CustomTrack({ url: 'http://x.com/c.mp4', name: 'custom' }, 0)
		// 5秒 * 25fps = 125帧
		expect(track.frameCount).toBe(125)
		const spr = await track.combine({ width: 1920, height: 1080 }, 1)
		// 125帧 / 25fps = 5秒 = 5,000,000μs
		expect(spr.time.duration).toBe(5_000_000)
	})

	it('新轨道 play 使用公共帧秒换算', () => {
		const originalAudio = globalThis.Audio
		const mockInstance = {
			src: '',
			currentTime: 0,
			paused: true,
			play: vi.fn(function (this: any) {
				this.paused = false
				return Promise.resolve()
			}),
			pause: vi.fn(function (this: any) {
				this.paused = true
			})
		}
		globalThis.Audio = vi.fn(() => mockInstance) as unknown as typeof Audio

		try {
			setFps(25)
			const track = new CustomTrack({ url: 'http://x.com/c.mp4', name: 'custom' }, 0)
			track.play(50)
			// 50帧 / 25fps = 2秒
			expect(mockInstance.currentTime).toBe(2)
		} finally {
			globalThis.Audio = originalAudio
		}
	})
})
