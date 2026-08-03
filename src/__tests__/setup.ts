import { afterEach, beforeEach, vi } from 'vitest'

// jsdom 没有 Worker，@webav/av-cliper 在模块加载/解码时可能引用，补一个最小桩
if (typeof globalThis.Worker === 'undefined') {
	;(globalThis as any).Worker = class Worker {
		constructor() {}
		postMessage() {}
		terminate() {}
		addEventListener() {}
		removeEventListener() {}
	}
}

// jsdom 没有 OffscreenCanvas，补一个带 2d context 的最小桩
if (typeof globalThis.OffscreenCanvas === 'undefined') {
	;(globalThis as any).OffscreenCanvas = class OffscreenCanvas {
		width: number
		height: number
		constructor(width: number, height: number) {
			this.width = width
			this.height = height
		}
		getContext() {
			return {
				font: '',
				textBaseline: '',
				textAlign: '',
				fillStyle: '',
				strokeStyle: '',
				lineWidth: 0,
				beginPath: () => {},
				moveTo: () => {},
				arcTo: () => {},
				closePath: () => {},
				fill: () => {},
				stroke: () => {},
				clearRect: () => {},
				fillRect: () => {},
				measureText: (t: string) => ({ width: t.length * 10 }),
				fillText: () => {},
				strokeText: () => {},
				drawImage: () => {},
				save: () => {},
				restore: () => {},
				translate: () => {},
				scale: () => {},
				setTransform: () => {}
			}
		}
	}
}

beforeEach(() => {
	// document.fonts 在 jsdom 下可能缺失
	if (typeof document !== 'undefined' && !(document as any).fonts) {
		;(document as any).fonts = { load: vi.fn().mockResolvedValue([]) }
	}
})

afterEach(() => {
	vi.restoreAllMocks()
})
