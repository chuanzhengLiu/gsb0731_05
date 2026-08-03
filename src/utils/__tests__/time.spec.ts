import { describe, it, expect, afterEach } from 'vitest'
import { formatPlayerTime } from '@/utils/time'
import { setFps } from '@/utils/frame'

afterEach(() => setFps(30))

describe('播放器时间显示 (formatPlayerTime)', () => {
	it('30fps：帧数按 时:分:秒:帧 显示', () => {
		expect(formatPlayerTime(0)).toBe('00:00:00:00')
		// 25 帧仍在第 0 秒内，剩余 25 帧
		expect(formatPlayerTime(25)).toBe('00:00:00:25')
		// 30 帧 = 整 1 秒
		expect(formatPlayerTime(30)).toBe('00:00:01:00')
		// 1 分钟 = 60*30 = 1800 帧
		expect(formatPlayerTime(1800)).toBe('00:01:00:00')
	})

	it('25fps：同样 25 帧变为整 1 秒（帧率单一来源生效）', () => {
		setFps(25)
		expect(formatPlayerTime(25)).toBe('00:00:01:00')
		// 24 帧仍在第 0 秒
		expect(formatPlayerTime(24)).toBe('00:00:00:24')
		// 1 分钟 = 60*25 = 1500 帧
		expect(formatPlayerTime(1500)).toBe('00:01:00:00')
	})
})
