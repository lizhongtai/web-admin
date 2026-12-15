<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import EyeBall from './EyeBall.vue'
import Pupil from './Pupil.vue'

const props = withDefaults(
  defineProps<{
    isTyping?: boolean
    showPassword?: boolean
    passwordLength?: number
  }>(),
  {
    isTyping: false,
    showPassword: false,
    passwordLength: 0
  }
)

const mouseX = ref(0)
const mouseY = ref(0)
const isPurpleBlinking = ref(false)
const isBlackBlinking = ref(false)
const isLookingAtEachOther = ref(false)
const isPurplePeeking = ref(false)

const activeTimers = new Set<number>()

const purpleRef = ref<HTMLElement | null>(null)
const blackRef = ref<HTMLElement | null>(null)
const yellowRef = ref<HTMLElement | null>(null)
const orangeRef = ref<HTMLElement | null>(null)

const onMouseMove = (e: MouseEvent) => {
  mouseX.value = e.clientX
  mouseY.value = e.clientY
}

let typingTimer = 0
let peekTimer = 0

const randomBlink = () => Math.random() * 4000 + 3000

const trackTimeout = (callback: () => void, delay: number) => {
  const id = window.setTimeout(() => {
    activeTimers.delete(id)
    callback()
  }, delay)

  activeTimers.add(id)
  return id
}

const clearTrackedTimeout = (id: number) => {
  clearTimeout(id)
  activeTimers.delete(id)
}

const clearAllTimers = () => {
  activeTimers.forEach((id) => clearTimeout(id))
  activeTimers.clear()
}

const startPurpleBlink = () => {
  trackTimeout(() => {
    isPurpleBlinking.value = true
    trackTimeout(() => {
      isPurpleBlinking.value = false
      startPurpleBlink()
    }, 150)
  }, randomBlink())
}

const startBlackBlink = () => {
  trackTimeout(() => {
    isBlackBlinking.value = true
    trackTimeout(() => {
      isBlackBlinking.value = false
      startBlackBlink()
    }, 150)
  }, randomBlink())
}

onMounted(() => {
  window.addEventListener('mousemove', onMouseMove)
  startPurpleBlink()
  startBlackBlink()
})

onUnmounted(() => {
  window.removeEventListener('mousemove', onMouseMove)
  clearAllTimers()
})

watch(
  () => props.isTyping,
  (typing) => {
    clearTrackedTimeout(typingTimer)
    if (typing) {
      isLookingAtEachOther.value = true
      typingTimer = trackTimeout(() => {
        isLookingAtEachOther.value = false
      }, 800)
    } else {
      isLookingAtEachOther.value = false
    }
  },
  { immediate: true }
)

watch(
  () => [props.passwordLength, props.showPassword] as const,
  ([len, show]) => {
    clearTrackedTimeout(peekTimer)

    if (len > 0 && show) {
      const schedulePeek = () => {
        peekTimer = trackTimeout(() => {
          isPurplePeeking.value = true
          trackTimeout(() => {
            isPurplePeeking.value = false
            schedulePeek()
          }, 800)
        }, Math.random() * 3000 + 2000)
      }
      schedulePeek()
    } else {
      isPurplePeeking.value = false
    }
  },
  { immediate: true }
)

const calculatePosition = (elRef: HTMLElement | null) => {
  if (!elRef) return { faceX: 0, faceY: 0, bodySkew: 0 }
  const rect = elRef.getBoundingClientRect()
  const centerX = rect.left + rect.width / 2
  const centerY = rect.top + rect.height / 3
  const deltaX = mouseX.value - centerX
  const deltaY = mouseY.value - centerY

  return {
    faceX: Math.max(-15, Math.min(15, deltaX / 20)),
    faceY: Math.max(-10, Math.min(10, deltaY / 30)),
    bodySkew: Math.max(-6, Math.min(6, -deltaX / 120))
  }
}

const purplePos = computed(() => calculatePosition(purpleRef.value))
const blackPos = computed(() => calculatePosition(blackRef.value))
const yellowPos = computed(() => calculatePosition(yellowRef.value))
const orangePos = computed(() => calculatePosition(orangeRef.value))

const isHidingPassword = computed(() => props.passwordLength > 0 && !props.showPassword)
const isPasswordVisible = computed(() => props.passwordLength > 0 && props.showPassword)

const purpleLookX = computed(() =>
  isPasswordVisible.value ? (isPurplePeeking.value ? 4 : -4) : isLookingAtEachOther.value ? 3 : undefined
)
const purpleLookY = computed(() =>
  isPasswordVisible.value ? (isPurplePeeking.value ? 5 : -4) : isLookingAtEachOther.value ? 4 : undefined
)
</script>

<template>
  <div class="characters">
    <div
      ref="purpleRef"
      class="char"
      :style="{
        left: '70px',
        width: '180px',
        height: isTyping || isHidingPassword ? '440px' : '400px',
        backgroundColor: '#6C5CE7',
        borderRadius: '10px 10px 0 0',
        zIndex: 1,
        transform: isPasswordVisible
          ? 'skewX(0deg)'
          : isTyping || isHidingPassword
            ? `skewX(${purplePos.bodySkew - 12}deg) translateX(40px)`
            : `skewX(${purplePos.bodySkew}deg)`,
        transformOrigin: 'bottom center'
      }"
    >
      <div
        class="char__eyes char__eyes--gap-8"
        :style="{
          left: isPasswordVisible ? '20px' : isLookingAtEachOther ? '55px' : `${45 + purplePos.faceX}px`,
          top: isPasswordVisible ? '35px' : isLookingAtEachOther ? '65px' : `${40 + purplePos.faceY}px`
        }"
      >
        <EyeBall
          :size="18"
          :pupil-size="7"
          :max-distance="5"
          eye-color="white"
          pupil-color="#2D2D2D"
          :is-blinking="isPurpleBlinking"
          :force-look-x="purpleLookX"
          :force-look-y="purpleLookY"
        />
        <EyeBall
          :size="18"
          :pupil-size="7"
          :max-distance="5"
          eye-color="white"
          pupil-color="#2D2D2D"
          :is-blinking="isPurpleBlinking"
          :force-look-x="purpleLookX"
          :force-look-y="purpleLookY"
        />
      </div>
    </div>

    <div
      ref="blackRef"
      class="char"
      :style="{
        left: '240px',
        width: '120px',
        height: '310px',
        backgroundColor: '#2D2D2D',
        borderRadius: '8px 8px 0 0',
        zIndex: 2,
        transform: isPasswordVisible
          ? 'skewX(0deg)'
          : isLookingAtEachOther
            ? `skewX(${blackPos.bodySkew * 1.5 + 10}deg) translateX(20px)`
            : isTyping || isHidingPassword
              ? `skewX(${blackPos.bodySkew * 1.5}deg)`
              : `skewX(${blackPos.bodySkew}deg)`,
        transformOrigin: 'bottom center'
      }"
    >
      <div
        class="char__eyes char__eyes--gap-6"
        :style="{
          left: isPasswordVisible ? '10px' : isLookingAtEachOther ? '32px' : `${26 + blackPos.faceX}px`,
          top: isPasswordVisible ? '28px' : isLookingAtEachOther ? '12px' : `${32 + blackPos.faceY}px`
        }"
      >
        <EyeBall
          :size="16"
          :pupil-size="6"
          :max-distance="4"
          eye-color="white"
          pupil-color="#2D2D2D"
          :is-blinking="isBlackBlinking"
          :force-look-x="isPasswordVisible ? -4 : isLookingAtEachOther ? 0 : undefined"
          :force-look-y="isPasswordVisible ? -4 : isLookingAtEachOther ? -4 : undefined"
        />
        <EyeBall
          :size="16"
          :pupil-size="6"
          :max-distance="4"
          eye-color="white"
          pupil-color="#2D2D2D"
          :is-blinking="isBlackBlinking"
          :force-look-x="isPasswordVisible ? -4 : isLookingAtEachOther ? 0 : undefined"
          :force-look-y="isPasswordVisible ? -4 : isLookingAtEachOther ? -4 : undefined"
        />
      </div>
    </div>

    <div
      ref="orangeRef"
      class="char"
      :style="{
        left: '0px',
        width: '240px',
        height: '200px',
        zIndex: 3,
        backgroundColor: '#FF9B6B',
        borderRadius: '120px 120px 0 0',
        transform: isPasswordVisible ? 'skewX(0deg)' : `skewX(${orangePos.bodySkew}deg)`,
        transformOrigin: 'bottom center'
      }"
    >
      <div
        class="char__eyes char__eyes--gap-8 char__eyes--fast"
        :style="{
          left: isPasswordVisible ? '50px' : `${82 + orangePos.faceX}px`,
          top: isPasswordVisible ? '85px' : `${90 + orangePos.faceY}px`
        }"
      >
        <Pupil
          :size="12"
          :max-distance="5"
          pupil-color="#2D2D2D"
          :force-look-x="isPasswordVisible ? -5 : undefined"
          :force-look-y="isPasswordVisible ? -4 : undefined"
        />
        <Pupil
          :size="12"
          :max-distance="5"
          pupil-color="#2D2D2D"
          :force-look-x="isPasswordVisible ? -5 : undefined"
          :force-look-y="isPasswordVisible ? -4 : undefined"
        />
      </div>
    </div>

    <div
      ref="yellowRef"
      class="char"
      :style="{
        left: '310px',
        width: '140px',
        height: '230px',
        backgroundColor: '#E8D754',
        borderRadius: '70px 70px 0 0',
        zIndex: 4,
        transform: isPasswordVisible ? 'skewX(0deg)' : `skewX(${yellowPos.bodySkew}deg)`,
        transformOrigin: 'bottom center'
      }"
    >
      <div
        class="char__eyes char__eyes--gap-6 char__eyes--fast"
        :style="{
          left: isPasswordVisible ? '20px' : `${52 + yellowPos.faceX}px`,
          top: isPasswordVisible ? '35px' : `${40 + yellowPos.faceY}px`
        }"
      >
        <Pupil
          :size="12"
          :max-distance="5"
          pupil-color="#2D2D2D"
          :force-look-x="isPasswordVisible ? -5 : undefined"
          :force-look-y="isPasswordVisible ? -4 : undefined"
        />
        <Pupil
          :size="12"
          :max-distance="5"
          pupil-color="#2D2D2D"
          :force-look-x="isPasswordVisible ? -5 : undefined"
          :force-look-y="isPasswordVisible ? -4 : undefined"
        />
      </div>
      <div
        class="char__mouth"
        :style="{
          left: isPasswordVisible ? '10px' : `${40 + yellowPos.faceX}px`,
          top: isPasswordVisible ? '88px' : `${88 + yellowPos.faceY}px`
        }"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.characters {
  position: relative;
  width: 550px;
  height: 400px;
}

.char {
  position: absolute;
  bottom: 0;
  transition: all 700ms ease-in-out;
}

.char__eyes {
  position: absolute;
  display: flex;
  transition: all 700ms ease-in-out;

  &--gap-6 {
    gap: 24px;
  }

  &--gap-8 {
    gap: 32px;
  }

  &--fast {
    transition: all 200ms ease-out;
  }
}

.char__mouth {
  position: absolute;
  width: 80px;
  height: 4px;
  background-color: #2d2d2d;
  border-radius: 9999px;
  transition: all 200ms ease-out;
}
</style>
