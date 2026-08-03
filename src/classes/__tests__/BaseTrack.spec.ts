import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import BaseTrack from '@/classes/BaseTrack'
import { setFps, DEFAULT_FPS } from '@/constants/track'
import type { Size } from '@/types'

class TestTrack extends BaseTrack {
	async draw() {
		return Promise.resolve()
	}
	async combine() {
		return {}
	}
}

interface MockAudio {
	src: string
	currentTime: number
	paused: boolean
	play: ReturnType<typeof vi.fn>
	pause: ReturnType<typeof vi.fn>
}

function createMockAudio(): MockAudio {
	return {
		src: '',
		currentTime: 0,
		paused: true,
		play: vi.fn(function (this: MockAudio) {
			this.paused = false
			return Promise.resolve()
		}),
		pause: vi.fn(function (this: MockAudio) {
			this.paused = true
		})
	}
}

describe('BaseTrack 公共能力', () => {
	let originalAudio: typeof Audio
	let mockAudioInstance: MockAudio

	beforeEach(() => {
		setFps(DEFAULT_FPS)
		originalAudio = globalThis.Audio
		mockAudioInstance = createMockAudio()
		globalThis.Audio = vi.fn(() => mockAudioInstance) as unknown as typeof Audio
	})

	afterEach(() => {
		globalThis.Audio = originalAudio
		vi.restoreAllMocks()
	})

	describe('播放暂停', () => {
		it('play: 无 url 时不创建 Audio 也不播放', () => {
			const track = new TestTrack('video', 'test')
			track.source = {}
			track.play(0)
			expect(globalThis.Audio).not.toHaveBeenCalled()
			expect(track.audio).toBeNull()
		})

		it('play: 有 url 时创建 Audio 并设置 currentTime', () => {
			const track = new TestTrack('video', 'test')
			track.source = { url: 'http://example.com/a.mp3' }
			track.start = 10
			track.offsetL = 5
			track.play(20)
			expect(globalThis.Audio).toHaveBeenCalledWith('http://example.com/a.mp3')
			expect(track.audio).not.toBeNull()
			// cutFrame - start - offsetL = 20 - 10 - 5 = 5帧; 5/30 = 0.1667秒
			expect(mockAudioInstance.currentTime).toBeCloseTo(5 / 30, 5)
			expect(mockAudioInstance.play).toHaveBeenCalled()
		})

		it('play: 已在播放时不重复调用 play', () => {
			const track = new TestTrack('video', 'test')
			track.source = { url: 'http://example.com/a.mp3' }
			mockAudioInstance.paused = false
			track.play(0)
			expect(mockAudioInstance.play).not.toHaveBeenCalled()
		})

		it('play: 第二次调用复用同一个 Audio 实例', () => {
			const track = new TestTrack('video', 'test')
			track.source = { url: 'http://example.com/a.mp3' }
			track.play(0)
			track.play(10)
			expect(globalThis.Audio).toHaveBeenCalledTimes(1)
		})

		it('pause: 无 audio 时不报错', () => {
			const track = new TestTrack('video', 'test')
			expect(() => track.pause()).not.toThrow()
		})

		it('pause: 正在播放时调用 audio.pause()', () => {
			const track = new TestTrack('video', 'test')
			track.source = { url: 'http://example.com/a.mp3' }
			track.play(0)
			expect(mockAudioInstance.paused).toBe(false)
			track.pause()
			expect(mockAudioInstance.pause).toHaveBeenCalled()
			expect(mockAudioInstance.paused).toBe(true)
		})

		it('pause: 已暂停时不重复调用 pause', () => {
			const track = new TestTrack('video', 'test')
			track.source = { url: 'http://example.com/a.mp3' }
			track.play(0)
			track.pause()
			mockAudioInstance.pause.mockClear()
			track.pause()
			expect(mockAudioInstance.pause).not.toHaveBeenCalled()
		})

		it('25fps 下 currentTime 换算正确', () => {
			setFps(25)
			const track = new TestTrack('video', 'test')
			track.source = { url: 'http://example.com/a.mp3' }
			track.start = 0
			track.offsetL = 0
			track.play(25)
			// 25帧 / 25fps = 1秒
			expect(mockAudioInstance.currentTime).toBe(1)
		})

		it('50帧在25fps下 = 2秒', () => {
			setFps(25)
			const track = new TestTrack('video', 'test')
			track.source = { url: 'http://example.com/a.mp3' }
			track.play(50)
			expect(mockAudioInstance.currentTime).toBe(2)
		})
	})

	describe('导出时长 setSpriteTime', () => {
		function createMockSprite() {
			return {
				time: { offset: 0, duration: 0 },
				rect: { x: 0, y: 0, w: 0, h: 0 }
			}
		}

		it('默认 duration = end - start', () => {
			const track = new TestTrack('video', 'test')
			track.start = 10
			track.end = 70
			const spr = createMockSprite()
			track.setSpriteTime(spr as any)
			// offset = 10 * (1e6/30), duration = 60 * (1e6/30)
			expect(spr.time.offset).toBeCloseTo(10 * (1e6 / 30), 1)
			expect(spr.time.duration).toBeCloseTo(60 * (1e6 / 30), 1)
		})

		it('durationFrames 参数覆盖默认值', () => {
			const track = new TestTrack('image', 'test')
			track.start = 5
			track.end = 125
			const spr = createMockSprite()
			track.setSpriteTime(spr as any, 120)
			expect(spr.time.offset).toBeCloseTo(5 * (1e6 / 30), 1)
			expect(spr.time.duration).toBeCloseTo(120 * (1e6 / 30), 1)
		})

		it('start=0 时 offset 为 0', () => {
			const track = new TestTrack('video', 'test')
			track.start = 0
			track.end = 30
			const spr = createMockSprite()
			track.setSpriteTime(spr as any)
			expect(spr.time.offset).toBe(0)
			expect(spr.time.duration).toBeCloseTo(1e6, 1)
		})

		it('25fps 下时间换算正确', () => {
			setFps(25)
			const track = new TestTrack('video', 'test')
			track.start = 0
			track.end = 25
			const spr = createMockSprite()
			track.setSpriteTime(spr as any)
			// 25帧 / 25fps = 1秒 = 1,000,000μs
			expect(spr.time.offset).toBe(0)
			expect(spr.time.duration).toBe(1_000_000)
		})

		it('25fps 下 50帧 = 2秒 = 2,000,000μs', () => {
			setFps(25)
			const track = new TestTrack('video', 'test')
			track.start = 0
			track.end = 50
			const spr = createMockSprite()
			track.setSpriteTime(spr as any)
			expect(spr.time.duration).toBe(2_000_000)
		})

		it('带裁剪 offsetL/offsetR 时 duration 为 end-start（由 splitClip 处理裁剪）', () => {
			const track = new TestTrack('video', 'test')
			track.start = 10
			track.end = 40
			track.offsetL = 5
			track.offsetR = 3
			const spr = createMockSprite()
			track.setSpriteTime(spr as any)
			// 轨道可见时长 = end - start = 30帧
			expect(spr.time.duration).toBeCloseTo(30 * (1e6 / 30), 1)
		})
	})

	describe('导出位置 setSpriteRect / setSpriteSize', () => {
		function createMockSprite() {
			return {
				time: { offset: 0, duration: 0 },
				rect: { x: 0, y: 0, w: 0, h: 0 }
			}
		}

		it('setSpriteRect: 按 outputRatio 缩放坐标和尺寸', () => {
			const track = new TestTrack('video', 'test')
			track.width = 100
			track.height = 200
			track.scale = 100
			const playerSize: Size = { width: 1920, height: 1080 }
			const spr = createMockSprite()
			track.setSpriteRect(spr as any, playerSize, 2)
			expect(spr.rect.w).toBe(200)
			expect(spr.rect.h).toBe(400)
		})

		it('setSpriteSize: 只设置宽高不设置坐标', () => {
			const track = new TestTrack('text', 'test')
			track.width = 100
			track.height = 50
			const spr = createMockSprite()
			track.setSpriteSize(spr as any, 1)
			expect(spr.rect.w).toBe(100)
			expect(spr.rect.h).toBe(50)
			expect(spr.rect.x).toBe(0)
			expect(spr.rect.y).toBe(0)
		})

		it('setSpriteSize: outputRatio 缩放', () => {
			const track = new TestTrack('text', 'test')
			track.width = 100
			track.height = 50
			const spr = createMockSprite()
			track.setSpriteSize(spr as any, 0.5)
			expect(spr.rect.w).toBe(50)
			expect(spr.rect.h).toBe(25)
		})
	})

	describe('等比适配 resize / containFit', () => {
		it('源尺寸小于容器时不缩放', () => {
			const track = new TestTrack('video', 'test')
			track.width = 100
			track.height = 100
			track.resize({ width: 1920, height: 1080 })
			expect(track.width).toBe(100)
			expect(track.height).toBe(100)
		})

		it('源宽度大于容器时按宽度缩放', () => {
			const track = new TestTrack('video', 'test')
			track.width = 2000
			track.height = 500
			track.resize({ width: 1000, height: 1000 })
			expect(track.width).toBe(1000)
			expect(track.height).toBe(250)
		})

		it('源高度大于容器时按高度缩放', () => {
			const track = new TestTrack('video', 'test')
			track.width = 500
			track.height = 2000
			track.resize({ width: 1000, height: 1000 })
			expect(track.width).toBe(250)
			expect(track.height).toBe(1000)
		})

		it('宽高都超出时取较小缩放比', () => {
			const track = new TestTrack('video', 'test')
			track.width = 2000
			track.height = 2000
			track.resize({ width: 1000, height: 500 })
			// width ratio = 0.5, height ratio = 0.25, min = 0.25
			expect(track.width).toBe(500)
			expect(track.height).toBe(500)
		})
	})

	describe('绘制属性', () => {
		it('drawWidth/drawHeight 根据 scale 计算', () => {
			const track = new TestTrack('video', 'test')
			track.width = 200
			track.height = 100
			expect(track.drawWidth).toBe(200)
			expect(track.drawHeight).toBe(100)
			track.scale = 50
			expect(track.drawWidth).toBe(100)
			expect(track.drawHeight).toBe(50)
		})

		it('getDrawX/getDrawY 居中加偏移', () => {
			const track = new TestTrack('video', 'test')
			track.width = 100
			track.height = 100
			track.scale = 100
			track.centerX = 0
			track.centerY = 0
			expect(track.getDrawX(200)).toBe(50)
			expect(track.getDrawY(200)).toBe(50)
			track.centerX = 10
			track.centerY = -20
			expect(track.getDrawX(200)).toBe(60)
			expect(track.getDrawY(200)).toBe(30)
		})
	})
})
