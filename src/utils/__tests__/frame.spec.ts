import { describe, it, expect, afterEach } from 'vitest'
import {
	fps,
	setFps,
	getUnitFrameMicroseconds,
	frame2Microsecond,
	frame2Second,
	frame2Millisecond,
	second2Frame
} from '@/utils/frame'

// 帧率是全局响应式单例，每个用例结束后复位为默认 30，避免相互污染
afterEach(() => {
	setFps(30)
})

describe('帧秒换算 (frame.ts)', () => {
	describe('默认 30fps', () => {
		it('单帧微秒数为 1e6/30', () => {
			expect(getUnitFrameMicroseconds()).toBeCloseTo(1e6 / 30, 6)
		})

		it('整秒帧数换算为精确的微秒/秒/毫秒', () => {
			// 30 帧 = 1 秒（微秒换算受浮点影响，用 toBeCloseTo）
			expect(frame2Microsecond(30)).toBeCloseTo(1_000_000, 3)
			expect(frame2Second(30)).toBe(1)
			expect(frame2Millisecond(30)).toBe(1000)
		})

		it('秒 -> 帧', () => {
			expect(second2Frame(1)).toBe(30)
			expect(second2Frame(2.5)).toBe(75)
		})

		it('0 帧换算为 0', () => {
			expect(frame2Microsecond(0)).toBe(0)
			expect(frame2Second(0)).toBe(0)
			expect(frame2Millisecond(0)).toBe(0)
		})
	})

	describe('setFps 配置帧率', () => {
		it('切到 25fps 后所有换算随之变化（单一来源生效）', () => {
			setFps(25)
			expect(fps.value).toBe(25)
			expect(getUnitFrameMicroseconds()).toBe(40_000)
			// 25 帧 = 1 秒
			expect(frame2Microsecond(25)).toBe(1_000_000)
			expect(frame2Second(25)).toBe(1)
			expect(frame2Millisecond(25)).toBe(1000)
			expect(second2Frame(1)).toBe(25)
		})

		it('同一帧数在不同帧率下换算结果不同', () => {
			setFps(30)
			const at30 = frame2Second(30) // 1s
			setFps(60)
			const at60 = frame2Second(30) // 0.5s
			expect(at30).toBe(1)
			expect(at60).toBe(0.5)
		})

		it('忽略非法帧率（非正数 / NaN / Infinity）', () => {
			setFps(25)
			setFps(0)
			expect(fps.value).toBe(25)
			setFps(-10)
			expect(fps.value).toBe(25)
			setFps(Number.NaN)
			expect(fps.value).toBe(25)
			setFps(Number.POSITIVE_INFINITY)
			expect(fps.value).toBe(25)
		})
	})
})
