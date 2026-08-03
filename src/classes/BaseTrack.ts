import { uniqueId } from 'lodash-es'
import { frame2Microsecond, frame2Second } from '@/utils/frame'
import type { ResourceType, Size } from '@/types'
import type { OffscreenSprite } from '@webav/av-cliper'

export default abstract class BaseTrack {
	id: string
	type: ResourceType
	name: string

	// 资源信息
	source: any
	format: string = ''

	// 播放载体（音视频轨道使用）
	audio: HTMLAudioElement | null = null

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

	/**
	 * 播放（音视频轨道）：按当前帧对齐音频进度并播放。
	 * @param cutFrame 当前播放帧
	 */
	play(cutFrame: number): void {
		if (!this.audio) {
			this.audio = new Audio(this.source.url)
		}
		if (this.audio?.paused) {
			this.audio.currentTime = frame2Second(cutFrame - this.start - this.offsetL)
			this.audio.play()
		}
	}

	/** 暂停（音视频轨道） */
	pause(): void {
		if (this.audio && !this.audio.paused) {
			this.audio.pause()
		}
	}

	/**
	 * 按帧区间设置合成对象的时间轴（帧 -> 微秒）。
	 * @param spr 合成精灵
	 * @param offsetFrame 起始帧
	 * @param durationFrame 持续帧数
	 */
	applySpriteTime(spr: OffscreenSprite, offsetFrame: number, durationFrame: number): void {
		spr.time = {
			offset: frame2Microsecond(offsetFrame),
			duration: frame2Microsecond(durationFrame)
		}
	}

	/**
	 * 按输出比例设置合成对象的绘制区域。
	 * @param spr 合成精灵
	 * @param playerSize 播放器尺寸，未提供时不设置 x/y
	 * @param outputRatio 输出缩放比例
	 */
	applySpriteRect(spr: OffscreenSprite, playerSize: Size | undefined, outputRatio: number): void {
		spr.rect.w = this.drawWidth * outputRatio
		spr.rect.h = this.drawHeight * outputRatio
		if (playerSize) {
			spr.rect.x = this.getDrawX(playerSize.width) * outputRatio
			spr.rect.y = this.getDrawY(playerSize.height) * outputRatio
		}
	}

	abstract draw(ctx: CanvasRenderingContext2D, size: Size, frameIndex: number): Promise<void>
	abstract combine(playerSize: Size, outputRatio: number): Promise<any>
}
