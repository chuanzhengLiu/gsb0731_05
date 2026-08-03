import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
	DEFAULT_FPS,
	getFps,
	setFps,
	secondToFrame,
	frameToSecond,
	frameToMs,
	frameToμs,
	msToFrame,
	unitFrame2μs,
	unitFrame2Ms,
	getMaxFrameCount
} from '@/constants/track'

describe('帧秒换算', () => {
	let originalFps: number

	beforeEach(() => {
		originalFps = getFps()
		setFps(DEFAULT_FPS)
	})

	afterEach(() => {
		setFps(originalFps)
	})

	describe('默认帧率 30fps', () => {
		it('secondToFrame: 1秒 = 30帧', () => {
			expect(secondToFrame(1)).toBe(30)
		})

		it('secondToFrame: 2.5秒 = 75帧', () => {
			expect(secondToFrame(2.5)).toBe(75)
		})

		it('frameToSecond: 30帧 = 1秒', () => {
			expect(frameToSecond(30)).toBe(1)
		})

		it('frameToSecond: 15帧 = 0.5秒', () => {
			expect(frameToSecond(15)).toBe(0.5)
		})

		it('frameToMs: 30帧 = 1000ms', () => {
			expect(frameToMs(30)).toBe(1000)
		})

		it('frameToMs: 1帧 ≈ 33.33ms', () => {
			expect(frameToMs(1)).toBeCloseTo(33.333, 2)
		})

		it('frameToμs: 30帧 = 1,000,000μs', () => {
			expect(frameToμs(30)).toBe(1_000_000)
		})

		it('frameToμs: 1帧 ≈ 33333.33μs', () => {
			expect(frameToμs(1)).toBeCloseTo(33333.33, 1)
		})

		it('msToFrame: 1000ms = 30帧', () => {
			expect(msToFrame(1000)).toBe(30)
		})

		it('msToFrame: 500ms = 15帧', () => {
			expect(msToFrame(500)).toBe(15)
		})

		it('unitFrame2μs: 1帧 = 33333.33μs', () => {
			expect(unitFrame2μs()).toBeCloseTo(33333.33, 1)
		})

		it('unitFrame2Ms: 1帧 = 33.33ms', () => {
			expect(unitFrame2Ms()).toBeCloseTo(33.333, 2)
		})

		it('getMaxFrameCount: 30*60*60 = 108000帧(1小时)', () => {
			expect(getMaxFrameCount()).toBe(30 * 60 * 60)
		})

		it('secondToFrame 与 frameToSecond 互逆', () => {
			expect(frameToSecond(secondToFrame(3.5))).toBe(3.5)
		})

		it('msToFrame 与 frameToMs 互逆', () => {
			expect(frameToMs(msToFrame(1500))).toBe(1500)
		})

		it('0秒/0帧 边界', () => {
			expect(secondToFrame(0)).toBe(0)
			expect(frameToSecond(0)).toBe(0)
			expect(frameToMs(0)).toBe(0)
			expect(msToFrame(0)).toBe(0)
		})
	})

	describe('切换到 25fps', () => {
		beforeEach(() => {
			setFps(25)
		})

		it('getFps 返回 25', () => {
			expect(getFps()).toBe(25)
		})

		it('secondToFrame: 1秒 = 25帧', () => {
			expect(secondToFrame(1)).toBe(25)
		})

		it('frameToSecond: 25帧 = 1秒', () => {
			expect(frameToSecond(25)).toBe(1)
		})

		it('frameToMs: 25帧 = 1000ms', () => {
			expect(frameToMs(25)).toBe(1000)
		})

		it('frameToMs: 1帧 = 40ms', () => {
			expect(frameToMs(1)).toBe(40)
		})

		it('frameToμs: 25帧 = 1,000,000μs', () => {
			expect(frameToμs(25)).toBe(1_000_000)
		})

		it('frameToμs: 1帧 = 40000μs', () => {
			expect(frameToμs(1)).toBe(40000)
		})

		it('msToFrame: 1000ms = 25帧', () => {
			expect(msToFrame(1000)).toBe(25)
		})

		it('unitFrame2Ms: 1帧 = 40ms', () => {
			expect(unitFrame2Ms()).toBe(40)
		})

		it('unitFrame2μs: 1帧 = 40000μs', () => {
			expect(unitFrame2μs()).toBe(40000)
		})

		it('getMaxFrameCount: 25*60*60 = 90000帧', () => {
			expect(getMaxFrameCount()).toBe(25 * 60 * 60)
		})

		it('180帧在25fps下 = 7.2秒', () => {
			expect(frameToSecond(180)).toBe(7.2)
		})

		it('180帧在25fps下 = 7200ms', () => {
			expect(frameToMs(180)).toBe(7200)
		})
	})

	describe('切换到 60fps', () => {
		beforeEach(() => {
			setFps(60)
		})

		it('1秒 = 60帧', () => {
			expect(secondToFrame(1)).toBe(60)
		})

		it('1帧 ≈ 16.67ms', () => {
			expect(frameToMs(1)).toBeCloseTo(16.667, 2)
		})

		it('60帧 = 1秒', () => {
			expect(frameToSecond(60)).toBe(1)
		})
	})
})
