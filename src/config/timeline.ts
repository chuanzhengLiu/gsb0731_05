import { ref, computed } from 'vue'

// 帧率是整个时间轴的单一数据源（single source of truth）。
// 使用 ref 保证在 Vue 组件中具备响应式：类/工具函数通过 getFps/setFps 读写，
// 组件通过 useFps() 拿到响应式引用，帧率变化后播放、时间轴、预览自动联动。
export const DEFAULT_FPS = 30
export const MAX_TRACK_DURATION_SECONDS = 60 * 60

const fps = ref(DEFAULT_FPS)

export function getFps(): number {
	return fps.value
}

export function setFps(value: number): void {
	if (value > 0) {
		fps.value = value
	}
}

// 供 Vue 组件使用的响应式帧率
export function useFps() {
	return computed(() => fps.value)
}

export function frameToSecond(frame: number): number {
	return frame / fps.value
}

export function secondToFrame(second: number): number {
	return second * fps.value
}

export function frameToMs(frame: number): number {
	return (frame * 1000) / fps.value
}

export function frameToμs(frame: number): number {
	return (frame * 1e6) / fps.value
}

export function getUnitFrame2μs(): number {
	return 1e6 / fps.value
}

// 缩略图采样间隔（微秒），默认每 1 秒取一帧。
// 不再在 webcodecs 中写死 1e6，统一从帧率配置推导。
const THUMBNAIL_INTERVAL_SECONDS = 1
export function getThumbnailStepμs(): number {
	return THUMBNAIL_INTERVAL_SECONDS * frameToμs(fps.value)
}
