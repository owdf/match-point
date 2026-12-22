<template>
  <view class="page">
    <view v-if="training" class="fullscreen-wrap">
      <view class="top-row">
        <view>
          <text class="label">当前阶段</text>
          <text class="stage-name">{{ currentStage.name || '未记录阶段' }}</text>
        </view>
        <text class="status" :class="{ active: running, overtime: isOvertime }">{{ statusText }}</text>
      </view>

      <view class="time-card">
        <text class="time-label">总剩余时间</text>
        <text class="main-time">{{ formatMMSSMS(totalRemainingMilliseconds) }}</text>
        <view class="progress-track">
          <view class="progress-fill" :style="{ width: totalProgress + '%' }"></view>
        </view>
        <text class="progress-text">总进度 {{ totalProgress }}%</text>
      </view>

      <view class="stage-card">
        <text class="time-label">当前阶段剩余</text>
        <text class="stage-time">{{ formatMMSSMS(stageRemainingMilliseconds) }}</text>
        <text class="stage-meta">已用 {{ formatMMSSMS(currentStageUsedMilliseconds) }} · 计划 {{ currentStage.minutes || 0 }} 分钟</text>
      </view>

      <view class="control-row">
        <button class="secondary-btn" @tap="addMarker">标记</button>
        <button class="primary-btn" @tap="toggleTimer">{{ primaryButtonText }}</button>
      </view>

      <button class="exit-btn" @tap="exitFullscreen">退出全屏</button>
    </view>

    <view v-else class="empty">
      <text class="empty-title">暂无进行中的训练</text>
      <button class="primary-btn single" @tap="goHome">返回首页</button>
    </view>
  </view>
</template>

<script setup>
import { onHide, onShow, onUnload } from '@dcloudio/uni-app'
import { useTrainingTimer } from '../../utils/training-timer.js'
import { formatMMSSMS } from '../../utils/time.js'

const {
  training, currentStage, currentStageUsedMilliseconds, running, isOvertime, toggleTimer,
  addMarker: markTime, restore, suspend, totalRemainingMilliseconds, stageRemainingMilliseconds,
  totalProgress, statusText, primaryButtonText
} = useTrainingTimer()

function addMarker() {
  if (markTime('重要节点')) uni.showToast({ title: '已标记当前时间', icon: 'success' })
}

function exitFullscreen() {
  suspend()
  uni.navigateBack({
    fail() {
      if (training.value?.templateId) {
        uni.redirectTo({ url: `/pages/training/timer?templateId=${encodeURIComponent(training.value.templateId)}` })
      } else {
        uni.switchTab({ url: '/pages/index/index' })
      }
    }
  })
}

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

onShow(() => restore())
onHide(() => suspend())
onUnload(() => suspend())
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 42rpx 34rpx 56rpx;
  background: #f7f4ea;
  box-sizing: border-box;
}

.fullscreen-wrap {
  min-height: calc(100vh - 98rpx);
  display: flex;
  flex-direction: column;
}

.top-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24rpx;
}

.label,
.time-label {
  display: block;
  font-size: 25rpx;
  color: #64706d;
}

.stage-name {
  display: block;
  margin-top: 12rpx;
  font-size: 42rpx;
  line-height: 1.25;
  font-weight: 750;
  color: #172121;
}

.status {
  flex-shrink: 0;
  padding: 10rpx 18rpx;
  border-radius: 999rpx;
  background: #eee8dc;
  color: #64706d;
  font-size: 23rpx;
}

.status.active {
  background: #e6f0ed;
  color: #0f5c5c;
}

.status.overtime {
  background: #fef2f2;
  color: #dc2626;
}

.time-card {
  margin-top: 42rpx;
  padding: 42rpx 34rpx;
  border-radius: 26rpx;
  background: #0f5c5c;
  box-shadow: 0 18rpx 38rpx rgba(15, 92, 92, 0.18);
}

.time-card .time-label {
  color: rgba(255, 255, 255, 0.74);
}

.main-time {
  display: block;
  margin-top: 28rpx;
  font-size: 86rpx;
  line-height: 1;
  font-weight: 800;
  color: #ffffff;
  white-space: nowrap;
}

.progress-track {
  height: 12rpx;
  margin-top: 34rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.22);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999rpx;
  background: #c99a2e;
}

.progress-text {
  display: block;
  margin-top: 14rpx;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.78);
}

.stage-card {
  margin-top: 26rpx;
  padding: 32rpx;
  border: 1rpx solid #e4ded0;
  border-radius: 20rpx;
  background: #ffffff;
}

.stage-time {
  display: block;
  margin-top: 18rpx;
  font-size: 58rpx;
  line-height: 1.1;
  font-weight: 750;
  color: #172121;
  white-space: nowrap;
}

.stage-meta {
  display: block;
  margin-top: 16rpx;
  font-size: 25rpx;
  color: #64706d;
}

.control-row {
  display: flex;
  gap: 18rpx;
  margin-top: auto;
  padding-top: 42rpx;
}

.primary-btn,
.secondary-btn,
.exit-btn {
  height: 88rpx;
  line-height: 88rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  font-size: 29rpx;
  font-weight: 650;
}

.primary-btn {
  flex: 1;
  background: #0f5c5c;
  color: #ffffff;
}

.secondary-btn {
  width: 190rpx;
  border: 1rpx solid #c99a2e;
  background: #f6e8c8;
  color: #7a570f;
}

.exit-btn {
  width: 100%;
  margin-top: 20rpx;
  border: 1rpx solid #e4ded0;
  background: #ffffff;
  color: #374151;
}

button::after {
  border: none;
}

.empty {
  padding-top: 160rpx;
  text-align: center;
}

.empty-title {
  display: block;
  margin-bottom: 30rpx;
  font-size: 30rpx;
  color: #64706d;
}

.primary-btn.single {
  width: 320rpx;
  margin: 0 auto;
}
</style>
