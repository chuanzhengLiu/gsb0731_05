import { OffscreenSprite, AudioClip } from '@webav/av-cliper'
import { audioDecoder, splitClip, second2Frame } from '@/utils'
import type { AudioSource } from '@/types'
import BaseTrack from './BaseTrack'

export class AudioTrack extends BaseTrack {
	constructor(source: AudioSource, cutFrame: number) {
		super('audio', source.name)
		this.source = source
		this.format = source.format
		// 获取音频时长，转换为frameCount
		this.frameCount = second2Frame(source.duration)
		this.start = cutFrame
		this.end = this.start + this.frameCount
	}
	// 播放/暂停复用 BaseTrack 的音频播放逻辑
	async draw() {
		// Audio tracks don't need to be drawn
		return Promise.resolve()
	}
	// 生成合成对象
	async combine() {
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
		// TODO：需要支持裁剪
		this.applySpriteTime(spr, this.start, this.end - this.start)

		return spr
	}
}
