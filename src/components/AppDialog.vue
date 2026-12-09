<script setup>
import { dialog, closeDialog, toastState } from '../ui.js'
</script>

<template>
  <div v-if="dialog.open" class="overlay" @click.self="closeDialog(false)">
    <div class="dialog">
      <p>{{ dialog.message }}</p>
      <div class="row">
        <button v-if="dialog.cancelText" class="btn ghost" @click="closeDialog(false)">{{ dialog.cancelText }}</button>
        <button class="btn" @click="closeDialog(true)">{{ dialog.okText }}</button>
      </div>
    </div>
  </div>
  <div v-if="toastState.text" class="toast">{{ toastState.text }}</div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(43, 45, 66, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  z-index: 20;
}
.dialog {
  background: #fff;
  border-radius: 22px;
  padding: 24px;
  width: min(420px, 100%);
}
.dialog p {
  margin: 0 0 20px;
  font-size: 20px;
  line-height: 1.5;
  white-space: pre-line;
}
.row {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
}
.toast {
  position: fixed;
  left: 50%;
  bottom: calc(100px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  background: #2b2d42;
  color: #fff;
  padding: 12px 22px;
  border-radius: 999px;
  z-index: 30;
}
</style>
