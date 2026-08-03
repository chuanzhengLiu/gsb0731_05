import { OffscreenSprite, AudioClip } from '@webav/av-cliper'
import { audioDecoder, splitClip } from '@/utils'
import type { AudioSource, Size } from '@/types'
import BaseTrack from './BaseTrack'
import { secondToFrame } from '@/constants/track'

export class AudioTrack extends BaseTrack {
	constructor(source: AudioSource, cutFrame: number) {
		super('audio', source.name)
		this.source = source
		this.format = source.format
		this.frameCount = secondToFrame(source.duration)
		this.start = cutFrame
		this.end = this.start + this.frameCount
	}

	async draw() {
		return Promise.resolve()
	}

	async combine(_playerSize?: Size, _outputRatio?: number) {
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
		this.setSpriteTime(spr)

		return spr
	}
}
