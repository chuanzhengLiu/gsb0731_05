import { describe, it, expect, afterEach, vi } from 'vitest'

// webcodecs 依赖浏览器/重型库，测试里只关心 splitClip 的裁剪时间语义，
// 因此把外部依赖桩掉，不引新依赖、不触发真实解码。
vi.mock('@webav/av-cliper', () => ({
	MP4Clip: class {},
	AudioClip: class {},
	decodeImg: vi.fn()
}))
vi.mock('element-plus', () => ({ ElMessage: { error: vi.fn() } }))
vi.mock('../file', () => ({ writeFile: vi.fn() }))

import { splitClip } from '@/utils/webcodecs'
import { setFps } from '@/utils/frame'

afterEach(() => setFps(30))

/**
 * 构造一个可记录 split 调用的假 clip。
 * av-cliper 的 split(microsecond) 返回 [左段, 右段]。
 */
function createFakeClip(label = 'root') {
	const calls: number[] = []
	const clip: any = {
		label,
		splitCalls: calls,
		async split(us: number) {
			calls.push(us)
			const left = createFakeClip(`${label}-L`)
			const right = createFakeClip(`${label}-R`)
			return [left, right]
		}
	}
	return clip
}

describe('导出裁剪时间换算 (splitClip)', () => {
	it('无裁剪(offsetL=offsetR=0)时原样返回，不调用 split', async () => {
		const clip = createFakeClip()
		const result = await splitClip(clip, { offsetL: 0, offsetR: 0, frameCount: 300 })
		expect(result).toBe(clip)
		expect(clip.splitCalls).toHaveLength(0)
	})

	it('仅左裁剪：在 offsetL 对应的微秒处切割，取右段', async () => {
		const clip = createFakeClip()
		// 30fps 下第 30 帧 = 1_000_000μs
		await splitClip(clip, { offsetL: 30, offsetR: 0, frameCount: 300 })
		expect(clip.splitCalls).toHaveLength(1)
		expect(clip.splitCalls[0]).toBeCloseTo(1_000_000, 3)
	})

	it('仅右裁剪：在 (frameCount-offsetR) 对应的微秒处切割，取左段', async () => {
		const clip = createFakeClip()
		// frameCount=300, offsetR=60 -> (300-60-0)=240 帧 = 8_000_000μs
		await splitClip(clip, { offsetL: 0, offsetR: 60, frameCount: 300 })
		expect(clip.splitCalls).toHaveLength(1)
		expect(clip.splitCalls[0]).toBeCloseTo(8_000_000, 3)
	})

	it('两端裁剪：先左切取右段，再对右段按剩余时长右切', async () => {
		const clip = createFakeClip()
		// offsetL=30 -> 左切于 1_000_000μs，得到 root-R
		// 剩余 (300-30-30)=240 帧 = 8_000_000μs -> 在 root-R 上右切
		await splitClip(clip, { offsetL: 30, offsetR: 30, frameCount: 300 })
		expect(clip.splitCalls).toHaveLength(1)
		expect(clip.splitCalls[0]).toBeCloseTo(1_000_000, 3)
	})

	it('裁剪时间随帧率变化（25fps）', async () => {
		setFps(25)
		const clip = createFakeClip()
		// 25fps 下第 25 帧 = 1_000_000μs
		await splitClip(clip, { offsetL: 25, offsetR: 0, frameCount: 250 })
		expect(clip.splitCalls).toHaveLength(1)
		expect(clip.splitCalls[0]).toBeCloseTo(1_000_000, 3)
	})
})
