import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// av-cliper 在模块加载时会实例化 Worker（jsdom 不支持），桩掉以便导入真实 VideoTrack。
// 本用例只验证轨道帧数字段随帧率重算，不触碰解码/合成。
vi.mock('@webav/av-cliper', () => ({
	OffscreenSprite: class {},
	ImgClip: class {},
	AudioClip: class {},
	MP4Clip: class {},
	Combinator: class {},
	decodeImg: vi.fn()
}))

import { useTrackStore } from '@/stores/track'
import { usePlayerStore } from '@/stores/player'
import { setFps, fps, frame2Microsecond } from '@/utils/frame'
import { VideoTrack } from '@/classes/VideoTrack'
import type { VideoSource } from '@/types'

const videoSource: VideoSource = {
	id: 'v1',
	url: 'blob:v',
	name: 'clip',
	format: 'mp4',
	duration: 10, // 秒
	width: 1920,
	height: 1080
}

let pinia: ReturnType<typeof createPinia>

beforeEach(() => {
	pinia = createPinia()
	setActivePinia(pinia)
	setFps(30)
})

afterEach(() => {
	setFps(30)
	// 释放当前 pinia 的 effect scope，停止 store 内的 fps watcher，
	// 避免跨用例累积的 watcher 都监听同一个模块级 fps 单例而相互污染。
	// _e 是 pinia 内部的 effectScope，测试里用它清理，故做类型断言。
	;(pinia as unknown as { _e: { stop: () => void } })._e.stop()
})

describe('切换帧率：已加入轨道按新帧率重算（真实时长不变）', () => {
	it('30fps 下 10s 视频=300帧；切到 25fps 后应为 250帧，时长仍是 10s', () => {
		const track = useTrackStore()
		const v = new VideoTrack(videoSource, 0)
		track.addTrack(v)

		// 初始：30fps
		expect(v.frameCount).toBe(300)
		expect(v.end).toBe(300)
		expect(track.frameCount).toBe(300)
		// 300 帧 @30fps = 10s
		expect(track.frameCount / fps.value).toBe(10)

		// 切到 25fps
		setFps(25)

		// 帧数按 25/30 重算 -> 250
		expect(v.frameCount).toBe(250)
		expect(v.start).toBe(0)
		expect(v.end).toBe(250)
		expect(track.frameCount).toBe(250)
		// 真实时长仍是 10s（这正是 bug 修复点：不再变成 12s）
		expect(track.frameCount / fps.value).toBe(10)
	})

	it('导出时长随帧率对齐素材真实时长（10s）', () => {
		const track = useTrackStore()
		const v = new VideoTrack(videoSource, 0)
		track.addTrack(v)

		// 30fps 导出时长 = (end-start) 帧 -> 微秒
		expect(frame2Microsecond(v.end - v.start)).toBeCloseTo(10_000_000, 3)

		setFps(25)
		// 25fps 下仍应是 10s，而非 12s
		expect(frame2Microsecond(v.end - v.start)).toBeCloseTo(10_000_000, 3)
	})

	it('带裁剪的轨道：offsetL/offsetR/start 一并按比例重算', () => {
		const track = useTrackStore()
		const v = new VideoTrack(videoSource, 30) // start=30 end=330
		v.offsetL = 30
		v.offsetR = 60
		track.addTrack(v)

		setFps(15) // ratio = 0.5

		expect(v.start).toBe(15) // 30 * 0.5
		expect(v.end).toBe(165) // 330 * 0.5
		expect(v.frameCount).toBe(150) // 300 * 0.5
		expect(v.offsetL).toBe(15) // 30 * 0.5
		expect(v.offsetR).toBe(30) // 60 * 0.5
	})

	it('playFrame 同步缩放，保持播放头真实时间位置', () => {
		const track = useTrackStore()
		const player = usePlayerStore()
		track.addTrack(new VideoTrack(videoSource, 0))
		player.playFrame = 60 // 30fps 下 = 2s

		setFps(15) // ratio 0.5
		expect(player.playFrame).toBe(30) // 15fps 下仍 = 2s
	})

	it('往返切换基本可复原（30→25→30）', () => {
		const track = useTrackStore()
		const v = new VideoTrack(videoSource, 0)
		track.addTrack(v)

		setFps(25)
		expect(v.frameCount).toBe(250)
		setFps(30)
		expect(v.frameCount).toBe(300)
	})

	it('相同帧率不触发重算', () => {
		const track = useTrackStore()
		const v = new VideoTrack(videoSource, 0)
		track.addTrack(v)
		setFps(30) // 与当前相同
		expect(v.frameCount).toBe(300)
	})
})
