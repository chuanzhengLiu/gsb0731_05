import { uniqueId } from 'lodash-es'
import type { OffscreenSprite } from '@webav/av-cliper'
import type { ResourceType, Size } from '@/types'
import { frameToSecond, unitFrame2μs } from '@/constants/track'
import { containFit } from '@/utils/math'

export default abstract class BaseTrack {
	id: string
	type: ResourceType
	name: string

	source: any
	format: string = ''

	width: number = 0
	height: number = 0
	scale: number = 100
	rotate: number = 0
	centerX: number = 0
	centerY: number = 0

	frameCount: number = 0
	start: number = 0
	end: number = 0

	offsetL: number = 0
	offsetR: number = 0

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
		const scale = containFit({ width: this.width, height: this.height }, size)
		this.width *= scale
		this.height *= scale
	}

	play(cutFrame: number): void {
		const url = this.source?.url
		if (!url) return
		if (!this.audio) {
			this.audio = new Audio(url)
		}
		if (this.audio?.paused) {
			this.audio.currentTime = frameToSecond(cutFrame - this.start - this.offsetL)
			this.audio.play()
		}
	}

	pause(): void {
		if (this.audio && !this.audio.paused) {
			this.audio.pause()
		}
	}

	setSpriteTime(spr: OffscreenSprite, durationFrames?: number): void {
		const duration = durationFrames ?? this.end - this.start
		const u = unitFrame2μs()
		spr.time = {
			offset: this.start * u,
			duration: duration * u
		}
	}

	setSpriteRect(spr: OffscreenSprite, playerSize: Size, outputRatio: number): void {
		spr.rect.x = this.getDrawX(playerSize.width) * outputRatio
		spr.rect.y = this.getDrawY(playerSize.height) * outputRatio
		spr.rect.w = this.drawWidth * outputRatio
		spr.rect.h = this.drawHeight * outputRatio
	}

	setSpriteSize(spr: OffscreenSprite, outputRatio: number): void {
		spr.rect.w = this.drawWidth * outputRatio
		spr.rect.h = this.drawHeight * outputRatio
	}

	abstract draw(ctx: CanvasRenderingContext2D, size: Size, frameIndex: number): Promise<void>
	abstract combine(playerSize: Size, outputRatio: number): Promise<any>
}
