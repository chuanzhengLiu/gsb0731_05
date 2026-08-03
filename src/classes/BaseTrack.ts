import { uniqueId } from 'lodash-es'
import { frameToμs, frameToSecond } from '@/config/timeline'
import type { ResourceType, Size } from '@/types'

export default abstract class BaseTrack {
	id: string
	type: ResourceType
	name: string

	// 资源信息
	source: any
	format: string = ''

	// 绘制信息
	width: number = 0
	height: number = 0
	scale: number = 100
	rotate: number = 0
	centerX: number = 0
	centerY: number = 0

	// 轨道信息
	frameCount: number = 0
	start: number = 0
	end: number = 0

	// 剪裁信息
	offsetL: number = 0
	offsetR: number = 0

	// 音视频播放元素
	audio: HTMLAudioElement | null = null

	constructor(type: ResourceType, name: string) {
		this.id = uniqueId()
		this.type = type
		this.name = name
	}

	get drawWidth(): number {
		return (this.width * this.scale) / 100
	}

	get drawHeight(): number {
		return (this.height * this.scale) / 100
	}

	getDrawX(width: number): number {
		return width / 2 - this.drawWidth / 2 + this.centerX
	}

	getDrawY(height: number): number {
		return height / 2 - this.drawHeight / 2 + this.centerY
	}

	resize(size: Size): void {
		let scale = 1
		if (this.width > size.width) {
			scale = size.width / this.width
		}
		if (this.height > size.height) {
			scale = Math.min(scale, size.height / this.height)
		}
		this.width *= scale
		this.height *= scale
	}

	// 音视频资源 url，子类按需覆盖
	getAudioUrl(): string | null {
		return this.source?.url ?? null
	}

	// 是否具备可播放的音视频
	canPlayAudio(): boolean {
		return !!this.getAudioUrl()
	}

	play(cutFrame: number) {
		const url = this.getAudioUrl()
		if (!url) {
			return
		}
		if (!this.audio) {
			this.audio = new Audio(url)
		}
		if (this.audio?.paused) {
			this.audio.currentTime = frameToSecond(cutFrame - this.start - this.offsetL)
			this.audio.play()
		}
	}

	pause() {
		if (this.audio && !this.audio.paused) {
			this.audio.pause()
		}
	}

	// 导出合成时的持续帧数。
	// 视频/音频：以轨道区间 end - start 为准（裁剪会同步修改 end）；
	// 图片/文本：以素材自身 frameCount 为准（裁剪通常只改 frameCount，不依赖 end）。
	// 子类可覆盖以保留各自的时长口径，避免图片/文本导出时长在裁剪后发生漂移。
	getDurationFrames(): number {
		return this.end - this.start
	}

	// 计算导出合成时 sprite 的时间偏移与持续时间（微秒）
	getSpriteTime(): { offset: number; duration: number } {
		return {
			offset: this.start * frameToμs(1),
			duration: this.getDurationFrames() * frameToμs(1)
		}
	}

	abstract draw(ctx: CanvasRenderingContext2D, size: Size, frameIndex: number): Promise<void>
	abstract combine(playerSize: Size, outputRatio: number): Promise<any>
}
