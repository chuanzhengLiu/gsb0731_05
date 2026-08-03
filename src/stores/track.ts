import { ref, reactive, computed, watch } from 'vue'
import { defineStore } from 'pinia'
import { checkTrackListOverlap, fps } from '@/utils'
import { usePlayerStore } from './player'
import type { AdsorptionLine, Resource, TrackListItem } from '@/types'

export const useTrackStore = defineStore('trackStore', () => {
	// 轨道列表
	const trackList = reactive<TrackListItem[]>([])
	// 轨道放大比例
	const trackScale = ref(parseInt(localStorage.trackS || '50'))

	const dragData = reactive({
		// 拖拽数据
		dataInfo: {} as Resource,
		dragType: '',
		dragPoint: {
			x: 0,
			y: 0
		},
		// 吸附辅助线
		fixLines: [] as AdsorptionLine[][],
		moveX: 0,
		moveY: 0
	})

	// 行内移动
	const moveTrackData = reactive({
		lineIndex: -1,
		itemIndex: -1
	})

	// 选中轨道中的资源(索引), -1表示未选中
	const selectedTrack = reactive({
		line: -1,
		index: -1
	})

	// 选中资源元素
	const selectResource = computed(() => {
		if (selectedTrack.line === -1) {
			return null
		}
		return trackList[selectedTrack.line]?.list[selectedTrack.index] || null
	})

	const frameCount = computed(() => {
		return trackList.reduce((res, { list }) => {
			return Math.max(
				list.reduce((max, track) => Math.max(max, track.end), 0),
				res
			)
		}, 0)
	})

	/**
	 * 添加轨道
	 * 输入: 资源
	 */
	function addTrack(resource: Resource) {
		const line = trackList.find(
			item => item.type === resource.type && !checkTrackListOverlap(item.list, resource).hasOverlap
		) as TrackListItem | undefined

		if (line) {
			const { insertIndex } = checkTrackListOverlap(line.list, resource)
			line.list.splice(insertIndex, 0, resource)
			selectedTrack.line = trackList.indexOf(line)
			selectedTrack.index = insertIndex
			return
		}

		// 没有轨道时，新增轨道插入
		const trackListItem = { type: resource.type, list: [resource] }
		// 音频类型插入最底层
		if (['audio'].includes(resource.type)) {
			trackList.push(trackListItem)
			selectedTrack.line = 0
			selectedTrack.index = 0
		} else {
			// 其他类型插入最顶层
			trackList.unshift(trackListItem)
			selectedTrack.line = trackList.length - 1
			selectedTrack.index = 0
		}
	}

	/**
	 * 删除轨道
	 * 输入：轨道行索引，轨道元素索引
	 */
	function removeTrack(lineIndex: number, itemIndex: number) {
		trackList[lineIndex].list.splice(itemIndex, 1)
		// 确保轨道行资源为空
		if (trackList[lineIndex].list.length === 0 && !trackList[lineIndex].main) {
			trackList.splice(lineIndex, 1)
		}
		if (trackList.length === 1 && trackList[0].list.length === 0) {
			trackList.splice(0, 1)
		}
	}

	/**
	 * 根据id选择轨道
	 * 输入：id
	 */
	function selectTrackById(id: string) {
		trackList.forEach((item, index) => {
			item.list.forEach((trackItem, trackIndex) => {
				if (trackItem.id === id) {
					// 选中轨道
					selectedTrack.line = index
					selectedTrack.index = trackIndex
				}
			})
		})
	}

	// --------------------------------------

	/**
	 * 切换工程帧率时，把已加入轨道自身持有的“帧数”按新帧率重算，
	 * 保证素材的真实时长（秒）不变。
	 *
	 * 轨道每个帧域字段都满足 “帧数 = 秒 × 帧率”，因此逐字段乘以 newFps/oldFps
	 * 就等价于按新帧率重新换算：start、end、frameCount、offsetL、offsetR 各自独立
	 * 缩放，都保持原来的真实秒数。这样导出用的 (end-start) 时长、splitClip 的裁剪帧
	 * 都随之按新帧率对齐素材真实时长，不会出现时间轴/播放器比素材多出几秒或导出时长偏差。
	 * playFrame 同步缩放以保持播放头的真实时间位置。
	 *
	 * 为什么逐字段缩放而不是用不变式反推 end：split 产生的副轨道 end 并不满足
	 * end = start + frameCount - offsetL - offsetR，反推会改变其现有行为；逐字段等比
	 * 缩放对普通轨道与 split 轨道都只是换算，完整保留既有语义。
	 *
	 * 取整说明：帧是离散量，缩放后四舍五入；真实时长以原始素材 duration 为准，
	 * 单帧以内的取整误差在切回原帧率时基本可复原（如 300→×25/30→250→×30/25→300）。
	 */
	watch(
		fps,
		(newFps, oldFps) => {
			if (!oldFps || newFps === oldFps) {
				return
			}
			const ratio = newFps / oldFps
			const rescale = (frameValue: number) => Math.round(frameValue * ratio)

			trackList.forEach(({ list }) => {
				list.forEach(track => {
					track.start = rescale(track.start)
					track.end = rescale(track.end)
					track.frameCount = rescale(track.frameCount)
					track.offsetL = rescale(track.offsetL)
					track.offsetR = rescale(track.offsetR)
				})
			})

			const playerStore = usePlayerStore()
			playerStore.playFrame = rescale(playerStore.playFrame)
		},
		// 同步刷新：帧数重算与帧率变化在同一步完成，避免出现 “帧率已变、帧数未重算”
		// 的瞬时不一致（时间轴/播放器一闪显示错误时长）。
		{ flush: 'sync' }
	)

	return {
		frameCount, // 帧数
		dragData, // 拖拽数据
		trackScale, // 轨道放大比例
		trackList, // 轨道列表
		moveTrackData, // 行内移动
		selectedTrack, // 选中轨道元素
		selectResource, // 选中资源元素
		addTrack, // 添加轨道
		removeTrack, // 删除轨道
		selectTrackById // 根据id选择轨道
	}
})
