import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import BaseTrack from '@/classes/BaseTrack'
import { setFps } from '@/utils/frame'
import type { Size } from '@/types'

/**
 * BaseTrack 是抽象公共层：帧秒换算、播放/暂停、导出时的时间轴与绘制区域装配
 * 都收敛在这里。用一个最小子类来验证“新轨道走公共层”即可继承全部能力，
 * 无需触碰 @webav/av-cliper 等重型依赖。
 */
class FakeTrack extends BaseTrack {
	constructor() {
		super('video', 'fake')
	}
	async draw(): Promise<void> {}
	async combine(): Promise<any> {
		return null
	}
}

// 记录 currentTime/play/pause 的假 HTMLAudioElement
class FakeAudio {
	currentTime = 0
	paused = true
	play = vi.fn(() => {
		this.paused = false
	})
	pause = vi.fn(() => {
		this.paused = true
	})
	constructor(public url: string) {}
}

// 记录 time/rect 装配的假 OffscreenSprite
function createFakeSprite() {
	return {
		time: { offset: 0, duration: 0 },
		rect: { x: 0, y: 0, w: 0, h: 0 }
	} as any
}

let audioInstances: FakeAudio[] = []

beforeEach(() => {
	audioInstances = []
	// @ts-expect-error 测试环境注入 Audio 构造函数
	globalThis.Audio = vi.fn((url: string) => {
		const a = new FakeAudio(url)
		audioInstances.push(a)
		return a
	})
})

afterEach(() => {
	setFps(30)
	vi.restoreAllMocks()
})

describe('轨道公共层 (BaseTrack)', () => {
	describe('新轨道走公共层：继承通用能力', () => {
		it('子类无需自己实现即可获得 play/pause/装配方法', () => {
			const t = new FakeTrack()
			expect(typeof t.play).toBe('function')
			expect(typeof t.pause).toBe('function')
			expect(typeof t.applySpriteTime).toBe('function')
			expect(typeof t.applySpriteRect).toBe('function')
		})

		it('id 唯一、type/name 由构造透传', () => {
			const a = new FakeTrack()
			const b = new FakeTrack()
			expect(a.id).not.toBe(b.id)
			expect(a.type).toBe('video')
			expect(a.name).toBe('fake')
		})

		it('drawWidth/drawHeight/getDrawX/getDrawY 按 scale 与居中计算', () => {
			const t = new FakeTrack()
			t.width = 200
			t.height = 100
			t.scale = 50 // 一半
			expect(t.drawWidth).toBe(100)
			expect(t.drawHeight).toBe(50)
			// 画布 1000 宽居中：1000/2 - 100/2 + centerX(0) = 450
			expect(t.getDrawX(1000)).toBe(450)
			expect(t.getDrawY(600)).toBe(275)
		})
	})

	describe('播放 / 暂停', () => {
		it('play 首次创建 Audio，并按 (帧-start-offsetL) 对齐音频进度', () => {
			const t = new FakeTrack()
			t.source = { url: 'blob:test' }
			t.start = 30
			t.offsetL = 10
			// 播放到第 90 帧：(90-30-10)=50 帧，30fps 下 = 50/30 秒
			t.play(90)
			expect(audioInstances).toHaveLength(1)
			expect(audioInstances[0].currentTime).toBeCloseTo(50 / 30, 6)
			expect(audioInstances[0].play).toHaveBeenCalledTimes(1)
			expect(audioInstances[0].paused).toBe(false)
		})

		it('play 复用已创建的 Audio，不重复 new', () => {
			const t = new FakeTrack()
			t.source = { url: 'blob:test' }
			t.play(30)
			t.audio!.pause() // 置为暂停以便再次播放
			t.play(60)
			expect(audioInstances).toHaveLength(1)
		})

		it('已在播放时再次 play 不重复调用（paused 为 false 时跳过）', () => {
			const t = new FakeTrack()
			t.source = { url: 'blob:test' }
			t.play(30)
			t.play(45)
			expect(audioInstances[0].play).toHaveBeenCalledTimes(1)
		})

		it('音频进度换算随帧率变化', () => {
			setFps(25)
			const t = new FakeTrack()
			t.source = { url: 'blob:test' }
			t.start = 0
			t.offsetL = 0
			t.play(25) // 25 帧 -> 25fps 下 = 1 秒
			expect(audioInstances[0].currentTime).toBeCloseTo(1, 6)
		})

		it('pause 仅在正在播放时调用底层 pause', () => {
			const t = new FakeTrack()
			t.source = { url: 'blob:test' }
			// 无 audio 时 pause 不报错
			expect(() => t.pause()).not.toThrow()
			t.play(0)
			t.pause()
			expect(t.audio!.pause).toHaveBeenCalledTimes(1)
			// 已暂停再 pause 不重复
			t.pause()
			expect(t.audio!.pause).toHaveBeenCalledTimes(1)
		})
	})

	describe('导出装配：applySpriteTime (帧 -> 微秒)', () => {
		it('offset/duration 按帧换算为微秒', () => {
			const t = new FakeTrack()
			const spr = createFakeSprite()
			// start=30, duration=90 帧
			t.applySpriteTime(spr, 30, 90)
			expect(spr.time.offset).toBeCloseTo(1_000_000, 3) // 30 帧
			expect(spr.time.duration).toBeCloseTo(3_000_000, 3) // 90 帧
		})

		it('导出时长随帧率变化（25fps）', () => {
			setFps(25)
			const t = new FakeTrack()
			const spr = createFakeSprite()
			t.applySpriteTime(spr, 25, 50)
			expect(spr.time.offset).toBeCloseTo(1_000_000, 3) // 25 帧 = 1s
			expect(spr.time.duration).toBeCloseTo(2_000_000, 3) // 50 帧 = 2s
		})
	})

	describe('导出装配：applySpriteRect (输出比例)', () => {
		it('提供 playerSize 时按 outputRatio 缩放 w/h 与居中定位 x/y', () => {
			const t = new FakeTrack()
			t.width = 200
			t.height = 100
			t.scale = 100
			const spr = createFakeSprite()
			const playerSize: Size = { width: 400, height: 300 }
			t.applySpriteRect(spr, playerSize, 2)
			expect(spr.rect.w).toBe(400) // 200 * 2
			expect(spr.rect.h).toBe(200) // 100 * 2
			// x = (400/2 - 200/2 + 0) * 2 = 200; y = (300/2 - 100/2) * 2 = 200
			expect(spr.rect.x).toBe(200)
			expect(spr.rect.y).toBe(200)
		})

		it('未提供 playerSize 时只设 w/h，不设 x/y（文本轨道语义）', () => {
			const t = new FakeTrack()
			t.width = 200
			t.height = 100
			const spr = createFakeSprite()
			t.applySpriteRect(spr, undefined, 1)
			expect(spr.rect.w).toBe(200)
			expect(spr.rect.h).toBe(100)
			expect(spr.rect.x).toBe(0)
			expect(spr.rect.y).toBe(0)
		})
	})
})
