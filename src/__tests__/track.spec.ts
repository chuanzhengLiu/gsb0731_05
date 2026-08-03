import { describe, it, expect, beforeEach, vi } from 'vitest'
import { VideoTrack } from '@/classes/VideoTrack'
import { AudioTrack } from '@/classes/AudioTrack'
import { ImageTrack } from '@/classes/ImageTrack'
import { TextTrack } from '@/classes/TextTrack'
import { setFps, DEFAULT_FPS, frameToμs } from '@/config/timeline'
import type { VideoSource, AudioSource, ImageSource, TextSource } from '@/types'

// vi.mock 会被提升到文件顶部，共享的 mock 必须通过 vi.hoisted 提前创建
const { mocks } = vi.hoisted(() => {
	class MockSprite {
		time: unknown
		rect = { x: 0, y: 0, w: 0, h: 0 }
		constructor(public clip?: unknown) {}
	}
	return {
		mocks: {
			OffscreenSprite: vi.fn((clip?: unknown) => new MockSprite(clip)),
			ImgClip: vi.fn(),
			MP4Clip: vi.fn(),
			AudioClip: vi.fn(),
			videoDecode: vi.fn().mockResolvedValue({ id: 'clip' }),
			videoGetFrame: vi.fn().mockResolvedValue(null),
			audioDecode: vi.fn().mockResolvedValue({ id: 'clip' }),
			imageDecode: vi.fn().mockResolvedValue([{}]),
			imageGetFrame: vi.fn().mockResolvedValue(null),
			splitClip: vi.fn().mockImplementation(async (source: unknown) => source),
			getTextRect: vi.fn().mockReturnValue({ width: 100, height: 24 })
		}
	}
})

vi.mock('@webav/av-cliper', () => ({
	OffscreenSprite: mocks.OffscreenSprite,
	ImgClip: mocks.ImgClip,
	MP4Clip: mocks.MP4Clip,
	AudioClip: mocks.AudioClip,
	decodeImg: vi.fn().mockResolvedValue([{}])
}))

vi.mock('@/utils', () => ({
	videoDecoder: {
		decode: mocks.videoDecode,
		getFrame: mocks.videoGetFrame
	},
	audioDecoder: {
		decode: mocks.audioDecode
	},
	imageDecoder: {
		decode: mocks.imageDecode,
		getFrame: mocks.imageGetFrame
	},
	splitClip: mocks.splitClip,
	getTextRect: mocks.getTextRect
}))

class MockAudio {
	src = ''
	currentTime = 0
	paused = true
	play = vi.fn(() => {
		this.paused = false
		return Promise.resolve()
	})
	pause = vi.fn(() => {
		this.paused = true
	})
	constructor(src?: string) {
		this.src = src || ''
	}
}

beforeEach(() => {
	setFps(DEFAULT_FPS)
	;(globalThis as any).Audio = MockAudio
	;(globalThis as any).createImageBitmap = vi.fn().mockResolvedValue({})
	// 仅清理调用记录，并恢复默认实现（不用 clearAllMocks，否则 mockReturnValue 会被清空）
	mocks.OffscreenSprite.mockClear()
	mocks.splitClip.mockClear()
	mocks.getTextRect.mockClear()
	mocks.getTextRect.mockReturnValue({ width: 100, height: 24 })
	mocks.splitClip.mockImplementation(async (source: unknown) => source)
	mocks.videoDecode.mockResolvedValue({ id: 'clip' })
	mocks.audioDecode.mockResolvedValue({ id: 'clip' })
	mocks.imageDecode.mockResolvedValue([{}])
})

function makeVideoSource(overrides: Partial<VideoSource> = {}): VideoSource {
	return {
		id: 'v1',
		url: 'blob:video',
		name: 'test.mp4',
		format: 'video/mp4',
		duration: 10,
		width: 1920,
		height: 1080,
		...overrides
	}
}

function makeAudioSource(overrides: Partial<AudioSource> = {}): AudioSource {
	return {
		id: 'a1',
		url: 'blob:audio',
		name: 'test.mp3',
		format: 'audio/mp3',
		duration: 10,
		...overrides
	}
}

function makeImageSource(overrides: Partial<ImageSource> = {}): ImageSource {
	return {
		id: 'i1',
		url: 'blob:image',
		name: 'test.png',
		format: 'image/png',
		width: 100,
		height: 100,
		...overrides
	}
}

function makeTextSource(overrides: Partial<TextSource> = {}): TextSource {
	return {
		content: 'hello',
		fill: '#fff',
		fontSize: 24,
		fontFamily: 'Arial',
		name: '文本',
		...overrides
	}
}

describe('BaseTrack play / pause', () => {
	it('video: creates audio element and seeks currentTime by fps', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		track.play(60) // 60 帧 / 30fps = 2s
		expect(track.audio).not.toBeNull()
		expect(track.audio!.src).toBe('blob:video')
		expect(track.audio!.currentTime).toBe(2)
	})

	it('video: respects offsetL when seeking', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		track.offsetL = 30
		track.play(60)
		expect(track.audio!.currentTime).toBe(1)
	})

	it('video: currentTime correct at 25fps', () => {
		setFps(25)
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		track.play(50)
		expect(track.audio!.currentTime).toBe(2)
	})

	it('pause pauses the audio element', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		track.play(0)
		expect(track.audio!.paused).toBe(false)
		track.pause()
		expect(track.audio!.pause).toHaveBeenCalled()
	})

	it('audio: creates audio element and seeks correctly', () => {
		const track = new AudioTrack(makeAudioSource({ duration: 10 }), 0)
		track.play(30)
		expect(track.audio).not.toBeNull()
		expect(track.audio!.src).toBe('blob:audio')
		expect(track.audio!.currentTime).toBe(1)
	})
})

describe('frameCount from duration uses fps', () => {
	it('video: 10s at 30fps = 300 frames', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		expect(track.frameCount).toBe(300)
		expect(track.end).toBe(300)
	})

	it('video: 10s at 25fps = 250 frames', () => {
		setFps(25)
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		expect(track.frameCount).toBe(250)
	})

	it('audio: 10s at 30fps = 300 frames', () => {
		const track = new AudioTrack(makeAudioSource({ duration: 10 }), 0)
		expect(track.frameCount).toBe(300)
	})

	it('image default 120 frames regardless of fps', () => {
		const track = new ImageTrack(makeImageSource(), 0)
		expect(track.frameCount).toBe(120)
		setFps(25)
		const track2 = new ImageTrack(makeImageSource(), 0)
		expect(track2.frameCount).toBe(120)
	})

	it('text default 180 frames regardless of fps', () => {
		const track = new TextTrack(makeTextSource(), 0)
		expect(track.frameCount).toBe(180)
	})
})

describe('export sprite time (getSpriteTime)', () => {
	it('video uses end - start for duration', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		const { offset, duration } = track.getSpriteTime()
		expect(offset).toBe(0)
		expect(duration).toBe(300 * frameToμs(1))
	})

	it('video respects non-zero start offset', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 60)
		const { offset, duration } = track.getSpriteTime()
		expect(offset).toBe(60 * frameToμs(1))
		expect(duration).toBe(300 * frameToμs(1))
	})

	it('image uses frameCount even if end drifts after crop', () => {
		const track = new ImageTrack(makeImageSource(), 0)
		// 模拟裁剪只改 frameCount 而 end 未同步的情况
		track.frameCount = 60
		const { duration } = track.getSpriteTime()
		expect(duration).toBe(60 * frameToμs(1))
		expect(duration).not.toBe((track.end - track.start) * frameToμs(1))
	})

	it('text uses frameCount even if end drifts after crop', () => {
		const track = new TextTrack(makeTextSource(), 0)
		track.frameCount = 90
		const { duration } = track.getSpriteTime()
		expect(duration).toBe(90 * frameToμs(1))
	})

	it('duration converts correctly at 25fps', () => {
		setFps(25)
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		const { duration } = track.getSpriteTime()
		// 250 帧 * (1e6/25) = 10,000,000 μs = 10s
		expect(duration).toBe(10_000_000)
	})

	it('image duration at 25fps follows frameCount', () => {
		setFps(25)
		const track = new ImageTrack(makeImageSource(), 0)
		const { duration } = track.getSpriteTime()
		// 120 帧 * 40000 = 4,800,000 μs = 4.8s
		expect(duration).toBe(4_800_000)
	})
})

describe('export duration includes crop (combine)', () => {
	it('video crop passes offsetL/offsetR to splitClip and sprite duration follows cut end', async () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		track.offsetL = 30
		track.offsetR = 70
		track.end = 230 // 裁剪后轨道结束帧
		await track.combine({ width: 1920, height: 1080 }, 1)

		expect(mocks.splitClip).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ offsetL: 30, offsetR: 70, frameCount: 300 })
		)
		const sprite = mocks.OffscreenSprite.mock.results[0].value
		expect(sprite.time.duration).toBe(230 * frameToμs(1))
		expect(sprite.time.offset).toBe(0)
	})

	it('image export duration always follows frameCount, not end', async () => {
		const track = new ImageTrack(makeImageSource(), 10)
		track.frameCount = 50
		track.end = 999 // 人为制造 end 与 frameCount 不一致
		await track.combine({ width: 100, height: 100 }, 1)
		const sprite = mocks.OffscreenSprite.mock.results[0].value
		expect(sprite.time.duration).toBe(50 * frameToμs(1))
		expect(sprite.time.offset).toBe(10 * frameToμs(1))
	})

	it('text export duration always follows frameCount, not end', async () => {
		const track = new TextTrack(makeTextSource(), 5)
		track.frameCount = 60
		track.end = 999
		await track.combine({ width: 100, height: 100 }, 1)
		const sprite = mocks.OffscreenSprite.mock.results[0].value
		expect(sprite.time.duration).toBe(60 * frameToμs(1))
	})
})

describe('video split', () => {
	it('split adjusts end/offsetR, copy gets offsetL', () => {
		const track = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		const copy = track.split(100)
		expect(track.end).toBe(100)
		expect(track.offsetR).toBe(200)
		expect(copy.start).toBe(100)
		expect(copy.offsetL).toBe(100)
	})
})

describe('all track types go through common base layer', () => {
	it('share getSpriteTime / play / pause / getDurationFrames', () => {
		const video = new VideoTrack(makeVideoSource({ duration: 1 }), 0)
		const audio = new AudioTrack(makeAudioSource({ duration: 1 }), 0)
		const image = new ImageTrack(makeImageSource(), 0)
		const text = new TextTrack(makeTextSource(), 0)

		for (const t of [video, audio, image, text]) {
			expect(typeof t.getSpriteTime).toBe('function')
			expect(typeof t.play).toBe('function')
			expect(typeof t.pause).toBe('function')
			expect(typeof t.getDurationFrames).toBe('function')
			const st = t.getSpriteTime()
			expect(st).toHaveProperty('offset')
			expect(st).toHaveProperty('duration')
			expect(st.duration).toBeGreaterThan(0)
		}
	})

	it('image/text override getDurationFrames to return frameCount', () => {
		const image = new ImageTrack(makeImageSource(), 0)
		const text = new TextTrack(makeTextSource(), 0)
		expect(image.getDurationFrames()).toBe(image.frameCount)
		expect(text.getDurationFrames()).toBe(text.frameCount)
	})

	it('video/audio use end - start for getDurationFrames', () => {
		const video = new VideoTrack(makeVideoSource({ duration: 10 }), 0)
		const audio = new AudioTrack(makeAudioSource({ duration: 10 }), 0)
		expect(video.getDurationFrames()).toBe(video.end - video.start)
		expect(audio.getDurationFrames()).toBe(audio.end - audio.start)
	})
})
