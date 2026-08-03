import { ref } from 'vue'

/**
 * 工程帧率与帧秒换算 —— 全局唯一、可配置的来源。
 *
 * 工程帧率是一个响应式的单一来源：调用 setFps() 或修改这里的默认值即可，
 * 播放、预览、时间轴、裁剪、导出所用到的帧⇄时间换算都会跟着变，
 * 不会再出现散落各处、漏改一处导致时间对不上的问题。
 */

// 工程帧率（帧/秒）。这是唯一的配置点：改默认值或调用 setFps() 即可全局生效。
export const fps = ref(30)

/**
 * 设置工程帧率。传入非正数将被忽略。
 * @param value 新的帧率
 */
export function setFps(value: number) {
	if (Number.isFinite(value) && value > 0) {
		fps.value = value
	}
}

/** 单帧对应的微秒数（@webav/av-cliper 的 time 使用微秒） */
export const getUnitFrameMicroseconds = () => 1e6 / fps.value

/** 帧数 -> 微秒 */
export const frame2Microsecond = (frame: number) => frame * getUnitFrameMicroseconds()

/** 帧数 -> 秒 */
export const frame2Second = (frame: number) => frame / fps.value

/** 帧数 -> 毫秒 */
export const frame2Millisecond = (frame: number) => (frame * 1000) / fps.value

/** 秒 -> 帧数 */
export const second2Frame = (second: number) => second * fps.value
