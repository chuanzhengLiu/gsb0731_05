import { describe, it, expect, beforeEach } from 'vitest'
import {
	getFps,
	setFps,
	useFps,
	frameToSecond,
	secondToFrame,
	frameToMs,
	frameToμs,
	getUnitFrame2μs,
	getThumbnailStepμs,
	DEFAULT_FPS
} from '@/config/timeline'

describe('timeline config & frame-second conversion', () => {
	beforeEach(() => {
		setFps(DEFAULT_FPS)
	})

	it('default fps is 30', () => {
		expect(getFps()).toBe(30)
	})

	it('setFps changes the global fps', () => {
		setFps(25)
		expect(getFps()).toBe(25)
		setFps(60)
		expect(getFps()).toBe(60)
	})

	it('useFps returns a reactive ref that follows setFps', () => {
		const fpsRef = useFps()
		expect(fpsRef.value).toBe(30)
		setFps(25)
		expect(fpsRef.value).toBe(25)
	})

	it('frameToSecond converts frames to seconds', () => {
		expect(frameToSecond(30)).toBe(1)
		expect(frameToSecond(0)).toBe(0)
		setFps(25)
		expect(frameToSecond(25)).toBe(1)
		expect(frameToSecond(50)).toBe(2)
	})

	it('secondToFrame converts seconds to frames', () => {
		expect(secondToFrame(1)).toBe(30)
		expect(secondToFrame(2)).toBe(60)
		setFps(25)
		expect(secondToFrame(1)).toBe(25)
	})

	it('frameToMs converts frames to milliseconds', () => {
		expect(frameToMs(1)).toBeCloseTo(33.333, 2)
		setFps(25)
		expect(frameToMs(1)).toBe(40)
	})

	it('frameToμs converts frames to microseconds', () => {
		expect(frameToμs(1)).toBe(1e6 / 30)
		setFps(25)
		expect(frameToμs(1)).toBe(1e6 / 25)
	})

	it('getUnitFrame2μs returns microseconds per frame', () => {
		expect(getUnitFrame2μs()).toBe(1e6 / 30)
		setFps(25)
		expect(getUnitFrame2μs()).toBe(1e6 / 25)
	})

	it('thumbnail step is derived from fps config and equals 1 second in μs', () => {
		expect(getThumbnailStepμs()).toBe(frameToμs(DEFAULT_FPS))
		expect(getThumbnailStepμs()).toBe(1e6)
		setFps(25)
		expect(getThumbnailStepμs()).toBe(frameToμs(25))
		expect(getThumbnailStepμs()).toBe(1e6)
		setFps(60)
		expect(getThumbnailStepμs()).toBe(1e6)
	})

	it('round-trip frame->second->frame preserves value', () => {
		expect(secondToFrame(frameToSecond(90))).toBe(90)
		setFps(25)
		expect(secondToFrame(frameToSecond(100))).toBe(100)
	})
})
