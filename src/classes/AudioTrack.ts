import { OffscreenSprite, AudioClip } from '@webav/av-cliper'
import { audioDecoder, splitClip } from '@/utils'
import { secondToFrame } from '@/config/timeline'
import type { AudioSource } from '@/types'
import BaseTrack from './BaseTrack'

export class AudioTrack extends BaseTrack {
	constructor(source: AudioSource, cutFrame: number) {
		super('audio', source.name)
		this.source = source
		this.format = source.format
		// 获取音频时长，转换为frameCount
		this.frameCount = secondToFrame(source.duration)
		this.start = cutFrame
		this.end = this.start + this.frameCount
	}
	async draw() {
		// Audio tracks don't need to be drawn
		return Promise.resolve()
	}
	// 生成合成对象
	async combine(): Promise<OffscreenSprite> {
		const audio = (await audioDecoder.decode({ id: this.source.id })) as AudioClip

		const clip = await splitClip(audio, {
			offsetL: this.offsetL,
			offsetR: this.offsetR,
			frameCount: this.frameCount
		})
		if (!clip) {
			throw new Error('clip is not ready')
		}
		const spr = new OffscreenSprite(clip)
		const { offset, duration } = this.getSpriteTime()
		// TODO：需要支持裁剪
		spr.time = {
			offset,
			duration
		}

		return spr
	}
}
