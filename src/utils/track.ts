import { VideoTrack } from '@/classes/VideoTrack'
import { AudioTrack } from '@/classes'
import type { Resource, TrackListItem } from '@/types'

type TypeGuard<T> = (value: unknown) => value is T

export function isOfCanPlayType(value: unknown): value is VideoTrack | AudioTrack {
	return value instanceof VideoTrack || value instanceof AudioTrack
}

export const getCurrentTrackItemList = <T>(
	trackList: TrackListItem[],
	currentFrame: number,
	isOfType: TypeGuard<T>
): T[] => {
	const trackItems: T[] = []
	trackList.forEach(({ list }) => {
		list.forEach(trackItem => {
			const { start, end } = trackItem
			if (start <= currentFrame && end >= currentFrame && isOfType(trackItem)) {
				trackItems.push(trackItem)
			}
		})
	})
	return trackItems
}

export function checkTrackListOverlap(trackList: Resource[], checkItem: Resource, moveIndex = -1) {
	const { start: insertStart, end: insertEnd } = checkItem
	let overLapIndex = -1
	let insertIndex = 0

	const hasOverlap = trackList.some((trackItem, index) => {
		if (moveIndex !== -1 && index === moveIndex) {
			return false
		}
		const { start, end } = trackItem
		if (
			(start <= insertStart && end >= insertEnd) ||
			(start >= insertStart && start < insertEnd) ||
			(end > insertStart && end <= insertEnd)
		) {
			overLapIndex = index
			return true
		} else {
			if (end <= insertStart) {
				insertIndex = index + 1
			}
			return false
		}
	})
	return {
		hasOverlap,
		overLapIndex,
		insertIndex
	}
}
