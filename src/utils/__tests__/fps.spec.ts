import { describe, it, expect, afterEach } from 'vitest'
import { computed } from 'vue'
import {
	getBaseFps,
	setBaseFps,
	secondsToFrames,
	framesToSeconds,
	framesToMilliseconds,
	framesToMicroseconds
} from '../fps'

// 每个用例结束后恢复默认帧率，避免污染其他用例
afterEach(() => {
	setBaseFps(30)
})

describe('帧率配置', () => {
	it('默认帧率为 30', () => {
		expect(getBaseFps()).toBe(30)
	})

	it('setBaseFps 修改后 getBaseFps 立即生效', () => {
		setBaseFps(25)
		expect(getBaseFps()).toBe(25)
	})

	it('帧率是响应式的，computed 引用后自动跟随', () => {
		const frameMs = computed(() => framesToMilliseconds(1))
		expect(frameMs.value).toBeCloseTo(1000 / 30)
		setBaseFps(25)
		expect(frameMs.value).toBe(40)
	})
})

describe('帧秒换算', () => {
	it('秒转帧', () => {
		expect(secondsToFrames(2)).toBe(60)
		expect(secondsToFrames(0)).toBe(0)
	})

	it('帧转秒', () => {
		expect(framesToSeconds(60)).toBe(2)
		expect(framesToSeconds(0)).toBe(0)
	})

	it('秒转帧与帧转秒互逆', () => {
		expect(framesToSeconds(secondsToFrames(3.5))).toBeCloseTo(3.5)
	})

	it('帧转毫秒', () => {
		expect(framesToMilliseconds(1)).toBeCloseTo(1000 / 30)
		expect(framesToMilliseconds(30)).toBe(1000)
	})

	it('帧转微秒', () => {
		expect(framesToMicroseconds(1)).toBeCloseTo(1e6 / 30)
		expect(framesToMicroseconds(30)).toBeCloseTo(1e6)
	})
})

describe('帧率修改后换算即时生效', () => {
	it('fps=25 时所有换算按新帧率计算', () => {
		setBaseFps(25)
		expect(secondsToFrames(2)).toBe(50)
		expect(framesToSeconds(50)).toBe(2)
		expect(framesToMilliseconds(1)).toBe(40)
		expect(framesToMicroseconds(25)).toBeCloseTo(1e6)
	})
})
