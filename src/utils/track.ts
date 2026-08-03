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

/**
 * 检查 checkItem 是否与当前 trackList 存在帧重叠部分
 * 返回值：
 * 1. 是否重叠
 * 2. 重叠的index
 * 3. 插入的index
 */
export function checkTrackListOverlap(trackList: Resource[], checkItem: Resource, moveIndex = -1) {
	const { start: insertStart, end: insertEnd } = checkItem
	let overLapIndex = -1
	let insertIndex = 0

	const hasOverlap = trackList.some((trackItem, index) => {
		// 行内移动情况下忽略掉移动元素
		if (moveIndex !== -1 && index === moveIndex) {
			return false
		}
		const { start, end } = trackItem
		// 当前列表中元素 开始帧处于新元素内部，或结束帧处于新元素内部，则视为重叠
		if (
			(start <= insertStart && end >= insertEnd) || // 添加节点的开始和结束位置位于老节点外 或 两端相等
			(start >= insertStart && start < insertEnd) || // 老节点开始位置在添加节点内部
			(end > insertStart && end <= insertEnd) // 老节点结束位置在添加节点内部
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
