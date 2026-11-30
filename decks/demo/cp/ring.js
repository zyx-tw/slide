// A ring of 12 equal slides. Shared by film.html and rules.html.
import * as THREE from "/vendor/three.min.js"

export const COUNT = 12
// One slot per second: the picture repeats every 60 frames.
export const OMEGA = (Math.PI * 2) / COUNT
const RADIUS = 3.3

export function createRing(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(1920, 1080, false)
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0x0a0a0a, 8, 14.5)
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 50)
  camera.position.set(0, 3.4, 10.5)
  camera.lookAt(0, -1.1, 0)

  const face = document.createElement("canvas")
  face.width = 480
  face.height = 270
  const g = face.getContext("2d")
  g.fillStyle = "#fafafa"
  g.fillRect(0, 0, 480, 270)
  const bar = (y, w, h, c) => {
    g.fillStyle = c
    g.beginPath()
    g.roundRect(40, y, w, h, h / 2)
    g.fill()
  }
  bar(40, 220, 32, "#a3a3a3")
  bar(96, 400, 20, "#d4d4d4")
  bar(140, 320, 20, "#d4d4d4")
  bar(184, 260, 20, "#d4d4d4")
  const map = new THREE.CanvasTexture(face)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8

  const group = new THREE.Group()
  scene.add(group)
  const material = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })
  const geometry = new THREE.PlaneGeometry(1.6, 0.9)
  const cards = Array.from({ length: COUNT }, () => {
    const m = new THREE.Mesh(geometry, material)
    group.add(m)
    return m
  })

  return ({ angle = 0, grow = 1, x = 0, y = 0, scale = 1 }) => {
    group.position.set(x, y, 0)
    group.scale.setScalar(scale)
    cards.forEach((m, i) => {
      const a = angle + (i * Math.PI * 2) / COUNT
      m.position.set(Math.cos(a) * RADIUS * grow, 0, Math.sin(a) * RADIUS * grow)
      m.rotation.y = Math.PI / 2 - a
      m.scale.setScalar(Math.max(grow, 1e-4))
    })
    renderer.render(scene, camera)
  }
}
