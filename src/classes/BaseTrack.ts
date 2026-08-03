import { uniqueId } from 'lodash-es'
import { framesToSeconds, framesToMicroseconds } from '@/utils'
import type { ResourceType, Size } from '@/types'
import type { OffscreenSprite } from '@webav/av-cliper'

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

	// 播放元素(音视频轨道使用)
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

	/**
	 * 初始化轨道时间轴信息
	 * @param frameCount 总帧数
	 * @param startFrame 在轨道上的起始帧
	 */
	protected setupTimeline(frameCount: number, startFrame: number): void {
		this.frameCount = frameCount
		this.start = startFrame
		this.end = this.start + this.frameCount
	}

	/**
	 * 播放(从cutFrame帧对应的时间开始播放音频)
	 * @param cutFrame 当前帧
	 */
	play(cutFrame: number) {
		if (!this.audio) {
			this.audio = new Audio(this.source.url)
		}
		if (this.audio?.paused) {
			this.audio.currentTime = framesToSeconds(cutFrame - this.start - this.offsetL)
			this.audio.play()
		}
	}

	pause() {
		if (this.audio && !this.audio.paused) {
			this.audio.pause()
		}
	}

	/**
	 * 计算合成对象的时间信息(帧转换为微秒)
	 * @param durationFrames 持续帧数
	 */
	protected spriteTime(durationFrames: number): { offset: number; duration: number } {
		return {
			offset: framesToMicroseconds(this.start),
			duration: framesToMicroseconds(durationFrames)
		}
	}

	/**
	 * 设置合成对象的位置与尺寸
	 * @param spr 合成对象
	 * @param playerSize 播放器尺寸，传入时才设置坐标
	 * @param outputRatio 输出比例
	 */
	protected applySpriteRect(spr: OffscreenSprite, playerSize?: Size, outputRatio?: number): void {
		const ratio = outputRatio ?? 1
		spr.rect.w = this.drawWidth * ratio
		spr.rect.h = this.drawHeight * ratio
		if (playerSize) {
			spr.rect.x = this.getDrawX(playerSize.width) * ratio
			spr.rect.y = this.getDrawY(playerSize.height) * ratio
		}
	}

	abstract draw(ctx: CanvasRenderingContext2D, size: Size, frameIndex: number): Promise<void>
	abstract combine(playerSize: Size, outputRatio: number): Promise<any>
}
