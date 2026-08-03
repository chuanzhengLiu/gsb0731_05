import { ref } from 'vue'

/**
 * 全局帧率配置与帧/时间换算
 *
 * 编辑器内所有帧率相关的读取与换算统一走这里：
 * - 新增轨道类型时，帧秒换算直接复用本模块的函数
 * - 调整工程帧率只有一处入口：修改 DEFAULT_BASE_FPS 或调用 setBaseFps
 * - 帧率以 ref 持有，组件内通过 computed 引用 getBaseFps() 即可响应帧率变化，
 *   播放、导出、时间轴、预览都会在下次计算时自动使用新帧率
 */

/** 默认工程帧率 */
const DEFAULT_BASE_FPS = 30

const baseFps = ref(DEFAULT_BASE_FPS)

/**
 * 获取当前工程帧率
 */
export function getBaseFps(): number {
	return baseFps.value
}

/**
 * 设置工程帧率
 * @param fps 目标帧率
 */
export function setBaseFps(fps: number): void {
	baseFps.value = fps
}

/**
 * 秒转帧
 * @param seconds 秒
 */
export function secondsToFrames(seconds: number): number {
	return seconds * baseFps.value
}

/**
 * 帧转秒
 * @param frames 帧数
 */
export function framesToSeconds(frames: number): number {
	return frames / baseFps.value
}

/**
 * 帧转毫秒
 * @param frames 帧数
 */
export function framesToMilliseconds(frames: number): number {
	return (frames * 1000) / baseFps.value
}

/**
 * 帧转微秒
 * @param frames 帧数
 */
export function framesToMicroseconds(frames: number): number {
	return frames * (1e6 / baseFps.value)
}
