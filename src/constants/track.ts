import { ref } from 'vue'

export const DEFAULT_FPS = 30

const fps = ref(DEFAULT_FPS)

export function getFps(): number {
	return fps.value
}

export function setFps(value: number): void {
	fps.value = value
}

export function useFps() {
	return fps
}

export function secondToFrame(second: number): number {
	return second * fps.value
}

export function frameToSecond(frame: number): number {
	return frame / fps.value
}

export function frameToMs(frame: number): number {
	return (frame * 1000) / fps.value
}

export function frameToμs(frame: number): number {
	return (frame * 1e6) / fps.value
}

export function msToFrame(ms: number): number {
	return (ms * fps.value) / 1000
}

export function unitFrame2μs(): number {
	return 1e6 / fps.value
}

export function unitFrame2Ms(): number {
	return 1000 / fps.value
}

export function getMaxFrameCount(): number {
	return fps.value * 60 * 60
}
