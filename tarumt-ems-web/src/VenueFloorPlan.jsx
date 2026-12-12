import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import axios from './api/client'

const defaultFrame = { width: 1800, height: 1800 }
const emptyLayout = []
const minDimension = 400
const maxDimension = 1800
const objectLimit = 750
const tools = [['select', 'Select / Move'], ['line', 'Draw Line'], ['text', 'Place Text'], ['seat', 'Place Seat'], ['circle', 'Circle'], ['square', 'Square']]
const toolMarks = { select: '↖', line: '╱', text: 'T', seat: '①', circle: '○', square: '□' }
const labels = { seat: 'Seat', line: 'Line', text: 'Text', circle: 'Circle', square: 'Square', icon: 'Event Icon' }
const eventIcons = {
  entrance: ['Entrance', '➜'],
  exit: ['Exit Door', '🚪'],
  'emergency-exit': ['Emergency Exit', '🏃'],
  stage: ['Stage', '🎭'],
  registration: ['Registration Desk', '📋'],
  information: ['Information Desk', 'ℹ'],
  ticket: ['Ticket Counter', '🎟'],
  accessible: ['Accessible Area', '♿'],
  stairs: ['Stairs', '▟'],
  lift: ['Lift', '🛗'],
  restroom: ['Restroom', '🚻'],
  'first-aid': ['First Aid', '✚'],
  'fire-extinguisher': ['Fire Extinguisher', '🧯'],
  security: ['Security', '🛡'],
  microphone: ['Microphone', '🎤'],
  speaker: ['Speaker', '🔊'],
  screen: ['Screen', '🖥'],
  camera: ['Camera', '📷'],
  lights: ['Lighting', '💡'],
  power: ['Power Outlet', '🔌'],
  wifi: ['Wi-Fi', '🛜'],
  food: ['Food Station', '🍴'],
  drinks: ['Drinks Station', '🥤'],
  water: ['Water Point', '💧'],
  table: ['Table', '▤'],
  booth: ['Exhibitor Booth', '🏪'],
  parking: ['Parking', '🅿'],
  waste: ['Waste Bin', '🗑'],
  recycling: ['Recycling', '♻'],
}
const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const palette = [
  ['Black', '#182039'], ['Gray', '#64748b'], ['White', '#ffffff'], ['Red', '#c62845'],
  ['Orange', '#dd6016'], ['Gold', '#b77900'], ['Green', '#20875e'], ['Teal', '#168c88'],
  ['Blue', '#2864c5'], ['Indigo', '#3e58a9'], ['Purple', '#7949b5'], ['Pink', '#bd3d7f'],
]
const frameEdges = {
  left: { axis: 'width', reverse: true }, right: { axis: 'width', reverse: false },
  top: { axis: 'height', reverse: true }, bottom: { axis: 'height', reverse: false },
}
const clamp = (value, max, min = 0) => Math.max(min, Math.min(max, value))

function stepZoom(value, direction) {
  const level = Math.round(value * 100) / 10
  const next = direction > 0 ? Math.floor(level) + 1 : Math.ceil(level) - 1
  return clamp(next / 10, 3, 1)
}

function textMetrics(ctx, object) {
  const fontSize = object.fontSize ?? 18
  const lineHeight = fontSize * 1.2
  ctx.font = `${object.italic ? 'italic ' : ''}${object.bold ? 'bold ' : ''}${fontSize}px sans-serif`
  const width = object.textWidth ?? clamp(ctx.measureText(object.text).width, Math.max(10, ctx.canvas.width - object.x), 10)
  const lines = []
  for (const paragraph of object.text.split(/\r?\n/)) {
    let line = ''
    for (const token of paragraph.match(/\s+|\S+/gu) ?? []) {
      if (ctx.measureText(line + token).width <= width) {
        line += token
        continue
      }
      if (line.trim()) lines.push(line.trimEnd())
      line = ''
      if (!token.trim()) continue
      for (const character of token) {
        if (line && ctx.measureText(line + character).width > width) {
          lines.push(line)
          line = ''
        }
        line += character
      }
    }
    lines.push(line.trimEnd())
  }
  return { lines, width, lineHeight, height: lines.length * lineHeight }
}

function draw(canvas, layout, selection = [], marquee = null, guides = []) {
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  let seatNumber = 0
  for (const object of layout) {
    ctx.fillStyle = object.color
    ctx.strokeStyle = object.color
    ctx.lineWidth = 3
    if (object.type === 'icon') {
      const { x, y, size } = object
      ctx.save()
      ctx.fillStyle = object.color
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `${size * 0.80}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`
      ctx.fillText(eventIcons[object.symbol]?.[1] ?? '?', x + size / 2, y + size / 2, size)
      ctx.restore()
    } else if (['square', 'circle', 'seat'].includes(object.type)) {
      const { x, y, size } = object
      const centerX = x + size / 2
      const centerY = y + size / 2
      ctx.lineWidth = clamp(size * 0.07, 4, 1)
      const inset = ctx.lineWidth / 2
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      if (object.type === 'seat' || object.type === 'circle') {
        ctx.arc(centerX, centerY, size / 2 - inset, 0, Math.PI * 2)
      } else {
        ctx.rect(x + inset, y + inset, size - 2 * inset, size - 2 * inset)
      }
      ctx.fill()
      ctx.stroke()
      if (object.type === 'seat') {
        ctx.save()
        ctx.fillStyle = object.color
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = `700 ${size * 0.48}px sans-serif`
        ctx.fillText(String(++seatNumber), centerX, centerY, size * 0.74)
        ctx.restore()
      }
    } else if (object.type === 'line') {
      ctx.beginPath()
      ctx.moveTo(object.x, object.y)
      ctx.lineTo(object.x2, object.y2)
      ctx.stroke()
    } else {
      const { lines, width, lineHeight } = textMetrics(ctx, object)
      ctx.textBaseline = 'top'
      lines.forEach((line, index) => ctx.fillText(line, object.x, object.y + index * lineHeight, width))
    }
  }
  for (const object of selection) {
    const { left, top, right, bottom } = bounds(ctx, object)
    ctx.strokeStyle = '#4438ca'
    ctx.lineWidth = 2
    ctx.setLineDash([5, 4])
    ctx.strokeRect(left - 3, top - 3, right - left + 6, bottom - top + 6)
    ctx.setLineDash([])
    if (selection.length === 1 && (object.size !== undefined || object.type === 'text')) {
      ctx.fillStyle = '#4438ca'
      ctx.fillRect(right - 5, (object.type === 'text' ? (top + bottom) / 2 : bottom) - 5, 10, 10)
    }
  }
  if (marquee) {
    const { left, top, right, bottom } = marquee
    ctx.fillStyle = '#4438ca22'
    ctx.strokeStyle = '#4438ca'
    ctx.lineWidth = 1
    ctx.fillRect(left, top, right - left, bottom - top)
    ctx.strokeRect(left, top, right - left, bottom - top)
  }
  ctx.strokeStyle = '#d62585'
  ctx.lineWidth = Math.max(1, canvas.width / (canvas.clientWidth || canvas.width))
  ctx.setLineDash([7, 4])
  for (const { axis, position } of guides) {
    ctx.beginPath()
    if (axis === 'x') {
      ctx.moveTo(position, 0)
      ctx.lineTo(position, canvas.height)
    } else {
      ctx.moveTo(0, position)
      ctx.lineTo(canvas.width, position)
    }
    ctx.stroke()
  }
  ctx.setLineDash([])
}

function region(start, end) {
  return { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y) }
}

function includes(rect, object) {
  return object.left >= rect.left && object.top >= rect.top && object.right <= rect.right && object.bottom <= rect.bottom
}

function bounds(ctx, object) {
  const { type, x, y, x2, y2, size } = object
  if (size !== undefined) return { left: x, top: y, right: x + size, bottom: y + size }
  if (type === 'line') return { left: Math.min(x, x2), top: Math.min(y, y2), right: Math.max(x, x2), bottom: Math.max(y, y2) }
  const metrics = textMetrics(ctx, object)
  return { left: x, top: y, right: Math.min(ctx.canvas.width, x + metrics.width), bottom: Math.min(ctx.canvas.height, y + metrics.height) }
}

function isHit(ctx, object, point) {
  if (object.type === 'line') {
    const dx = object.x2 - object.x
    const dy = object.y2 - object.y
    const ratio = clamp(((point.x - object.x) * dx + (point.y - object.y) * dy) / (dx * dx + dy * dy || 1), 1)
    return Math.hypot(point.x - object.x - ratio * dx, point.y - object.y - ratio * dy) <= 7
  }
  const { left, top, right, bottom } = bounds(ctx, object)
  return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom
}

function groupBounds(ctx, objects) {
  const boxes = objects.map((object) => bounds(ctx, object))
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    top: Math.min(...boxes.map((box) => box.top)),
    right: Math.max(...boxes.map((box) => box.right)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  }
}

function alignmentPoints(box) {
  return {
    x: [box.left, (box.left + box.right) / 2, box.right],
    y: [box.top, (box.top + box.bottom) / 2, box.bottom],
  }
}

function snapGuide(points, targets, threshold, min, max) {
  let match = null
  for (const point of points) {
    for (const position of targets) {
      const delta = position - point
      if (delta >= min && delta <= max && Math.abs(delta) <= threshold &&
          (!match || Math.abs(delta) < Math.abs(match.delta))) {
        match = { delta, position }
      }
    }
  }
  return match
}

function translate(object, x, y) {
  return {
    ...object, x: object.x + x, y: object.y + y,
    ...(object.type === 'line' && { x2: object.x2 + x, y2: object.y2 + y }),
  }
}

function resizeObject(object, size, width, height) {
  return { ...object, size, x: Math.min(object.x, width - size), y: Math.min(object.y, height - size) }
}

export default function VenueFloorPlan({ venueId, onDraftSave, initialDraft }) {
  const id = useId()
  const draftMode = Boolean(onDraftSave)
  const canvas = useRef(null)
  const floorFrame = useRef(null)
  const previewCanvas = useRef(null)
  const draftPreviewCanvas = useRef(null)
  const editor = useRef(null)
  const exitDialog = useRef(null)
  const inlineText = useRef(null)
  const workspace = useRef(null)
  const gesture = useRef(null)
  const frameGesture = useRef(null)
  const zoomLevel = useRef(1)
  const zoomAnchor = useRef(null)
  const lastWorkspacePointer = useRef(null)
  const [frame, setFrame] = useState(() => initialDraft ? { width: initialDraft.width, height: initialDraft.height } : defaultFrame)
  const [zoom, setZoom] = useState(1)
  const [workspaceSize, setWorkspaceSize] = useState(null)
  const [frameDragScale, setFrameDragScale] = useState(null)
  const [previewing, setPreviewing] = useState(false)
  const [layout, setLayout] = useState(initialDraft?.layout ?? emptyLayout)
  const [saved, setSaved] = useState(initialDraft ?? null)
  const [uploadedImage, setUploadedImage] = useState(null)
  const [venueSeats, setVenueSeats] = useState(0)
  const [showUploaded, setShowUploaded] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [uploadNotice, setUploadNotice] = useState('')
  const [loading, setLoading] = useState(!draftMode)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [tool, setTool] = useState('select')
  const [iconSymbol, setIconSymbol] = useState('')
  const [batchType, setBatchType] = useState('seat')
  const [batchSize, setBatchSize] = useState('40')
  const [color, setColor] = useState('#3e58a9')
  const [textEdit, setTextEdit] = useState(null)
  const [selectedIndices, setSelectedIndices] = useState([])
  const [clipboard, setClipboard] = useState([])
  const [draft, setDraft] = useState(null)
  const [marquee, setMarquee] = useState(null)
  const [guides, setGuides] = useState([])
  const editingTextIndex = textEdit?.index
  const editingText = textEdit !== null
  const selectedIndex = selectedIndices.length === 1 ? selectedIndices[0] : null
  const selected = layout[selectedIndex]
  const seatNumbers = new Map()
  layout.forEach((item, index) => {
    if (item.type === 'seat') seatNumbers.set(index, seatNumbers.size + 1)
  })
  const seatCount = seatNumbers.size
  const { width, height } = frame
  const fitScale = workspaceSize
    ? clamp(Math.min((workspaceSize.width - 56) / width, (workspaceSize.height - 56) / height), 1, 0.02)
    : 1
  const fittedScale = fitScale * zoom
  // Keep the drag scale stable until the enlarged frame needs to fit the workspace.
  const scale = Math.min(frameDragScale ?? fittedScale, fittedScale)
  const maximumSize = Math.min(width, height)
  const batchCount = layout.filter((item) => (item.symbol ?? item.type) === batchType).length
  const validBatchSize = Number.isFinite(Number(batchSize)) && Number(batchSize) >= 10 && Number(batchSize) <= maximumSize
  const disabled = loading || loadFailed || saving || uploading
  const full = layout.length >= objectLimit
  const previewFrame = saved ?? defaultFrame
  const savedLayout = saved?.layout ?? emptyLayout
  const dirty = layout !== savedLayout || width !== previewFrame.width || height !== previewFrame.height

  useEffect(() => {
    if (draftMode) return
    const controller = new AbortController()
    axios.get(`/api/venues/${venueId}/floor-plan`, { signal: controller.signal })
      .then(({ data }) => {
        setSaved(data.plan)
        setUploadedImage(data.floor_plan_image)
        setShowUploaded(Boolean(data.floor_plan_image) && (data.floor_plan_type !== 'drawn' || !data.plan))
        setVenueSeats(data.no_of_seats)
        setLayout(data.plan?.layout ?? emptyLayout)
        setFrame(data.plan ? { width: data.plan.width, height: data.plan.height } : defaultFrame)
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [venueId, draftMode])

  useEffect(() => {
    if (canvas.current) {
      const shown = editingTextIndex != null ? layout.filter((_, index) => index !== editingTextIndex) : layout
      const selectedObjects = selectedIndices.filter((index) => index !== editingTextIndex).map((index) => layout[index])
      draw(canvas.current, draft ? [...shown, draft] : shown, selectedObjects, marquee, guides)
    }
  }, [layout, draft, selectedIndices, marquee, guides, width, height, editingTextIndex])

  useEffect(() => {
    if (previewCanvas.current) draw(previewCanvas.current, saved?.layout ?? [])
  }, [saved])

  useEffect(() => {
    if (previewing && draftPreviewCanvas.current) draw(draftPreviewCanvas.current, layout)
  }, [previewing, layout, width, height])

  useEffect(() => {
    if (!editingText) return
    const focus = requestAnimationFrame(() => inlineText.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(focus)
  }, [editingText])

  useEffect(() => {
    const surface = workspace.current
    const observer = new ResizeObserver(() => {
      if (surface.offsetWidth && surface.offsetHeight) {
        setWorkspaceSize({ width: surface.offsetWidth, height: surface.offsetHeight })
      }
    })
    observer.observe(surface)
    return () => observer.disconnect()
  }, [])

  const zoomAt = useCallback((next, pointer = lastWorkspacePointer.current) => {
    if (next === zoomLevel.current || gesture.current || frameGesture.current) return
    const surface = workspace.current.getBoundingClientRect()
    const frameBounds = floorFrame.current.getBoundingClientRect()
    const inWorkspace = pointer && pointer.x >= surface.left && pointer.x <= surface.right &&
      pointer.y >= surface.top && pointer.y <= surface.bottom
    const x = inWorkspace ? pointer.x : (surface.left + surface.right) / 2
    const y = inWorkspace ? pointer.y : (surface.top + surface.bottom) / 2
    zoomAnchor.current = {
      x, y,
      frameX: (x - frameBounds.left) / frameBounds.width,
      frameY: (y - frameBounds.top) / frameBounds.height,
    }
    zoomLevel.current = next
    setZoom(next)
  }, [])

  useLayoutEffect(() => {
    const anchor = zoomAnchor.current
    if (!anchor) return
    zoomAnchor.current = null
    const bounds = floorFrame.current.getBoundingClientRect()
    workspace.current.scrollBy(
      bounds.left + bounds.width * anchor.frameX - anchor.x,
      bounds.top + bounds.height * anchor.frameY - anchor.y,
    )
  }, [zoom])

  useEffect(() => {
    const surface = workspace.current
    function zoomWithWheel(event) {
      if (!event.ctrlKey) return
      event.preventDefault()
      if (!event.deltaY) return
      const next = clamp(zoomLevel.current * (event.deltaY < 0 ? 1.12 : 1 / 1.12), 3, 1)
      zoomAt(next, { x: event.clientX, y: event.clientY })
    }
    surface.addEventListener('wheel', zoomWithWheel, { passive: false })
    return () => surface.removeEventListener('wheel', zoomWithWheel)
  }, [zoomAt])

  function frameResizeSnapshot(edge) {
    const { axis, reverse } = frameEdges[edge]
    const size = frame[axis]
    const horizontal = axis === 'width'
    const limits = layout.length ? groupBounds(canvas.current.getContext('2d'), layout) : null
    const occupied = !limits ? 0 : horizontal
      ? (reverse ? size - limits.left : limits.right)
      : (reverse ? size - limits.top : limits.bottom)
    return { axis, reverse, horizontal, size, originals: layout, minimum: clamp(Math.ceil(occupied), maxDimension, minDimension) }
  }

  function resizeFrame(action, value) {
    const { axis, reverse, horizontal, size, originals, minimum } = action
    const next = size < minDimension && value <= size ? size : clamp(Math.round(value), maxDimension, minimum)
    setFrame((current) => current[axis] === next ? current : { ...current, [axis]: next })
    if (reverse) {
      const delta = next - size
      setLayout(delta === 0 ? originals : originals.map((object) =>
        translate(object, horizontal ? delta : 0, horizontal ? 0 : delta)))
    }
    setNotice('')
  }

  function startFrameResize(event, edge) {
    if (disabled || !event.isPrimary || event.button !== 0) return
    const rect = canvas.current.getBoundingClientRect()
    const action = frameResizeSnapshot(edge)
    frameGesture.current = {
      ...action, start: action.horizontal ? event.clientX : event.clientY,
      scale: action.horizontal ? width / rect.width : height / rect.height,
    }
    setFrameDragScale(scale)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function dragFrameHandle(event) {
    const active = frameGesture.current
    if (!active || !event.isPrimary) return
    const position = active.horizontal ? event.clientX : event.clientY
    const available = active.horizontal ? workspace.current.clientWidth : workspace.current.clientHeight
    const centeredDistance = Math.max(0, (available - 56 - active.size / active.scale) / 2)
    const delta = (position - active.start) * (active.reverse ? -1 : 1)
    const centeredDelta = Math.min(delta, centeredDistance)
    resizeFrame(active, active.size + (delta + centeredDelta) * active.scale)
  }

  function resizeFrameWithKey(event, edge) {
    const { axis, reverse } = frameEdges[edge]
    const decrease = axis === 'width' ? 'ArrowLeft' : 'ArrowUp'
    const increase = axis === 'width' ? 'ArrowRight' : 'ArrowDown'
    if (event.key !== decrease && event.key !== increase) return
    event.preventDefault()
    const action = frameResizeSnapshot(edge)
    const delta = (event.key === increase ? 10 : -10) * (reverse ? -1 : 1)
    resizeFrame(action, action.size + delta)
  }

  function resetZoom() {
    zoomAnchor.current = null
    zoomLevel.current = 1
    setZoom(1)
    requestAnimationFrame(() => {
      workspace.current?.scrollTo(0, 0)
    })
  }

  function openEditor() {
    setPreviewing(false)
    editor.current.showModal()
    resetZoom()
  }

  function point(event) {
    const rect = canvas.current.getBoundingClientRect()
    return {
      x: clamp((event.clientX - rect.left) * width / rect.width, width),
      y: clamp((event.clientY - rect.top) * height / rect.height, height),
    }
  }

  function replace(index, object) {
    setLayout((items) => items.map((item, position) => position === index ? object : item))
    setNotice('')
  }

  function applyBatchSize() {
    const size = Number(batchSize)
    setLayout((items) => items.map((item) => (item.symbol ?? item.type) === batchType
      ? resizeObject(item, size, width, height) : item))
    setNotice('')
  }

  function add(object) {
    if (full) return
    setLayout((items) => [...items, object])
    setSelectedIndices([layout.length])
    setNotice('')
  }

  function placeSeat({ x, y }) {
    const size = clamp(Math.round(30 / scale), maximumSize, 10)
    add({ type: 'seat', x: clamp(x - size / 2, width - size), y: clamp(y - size / 2, height - size), size, color })
    setTool('select')
  }

  function beginText(object, index = null) {
    setTextEdit({ object, index, value: object.text })
    setError('')
  }

  function fitTextObject(object) {
    const { width: textWidth, height: textHeight } = textMetrics(canvas.current.getContext('2d'), object)
    return { ...object, x: clamp(object.x, width - textWidth), y: clamp(object.y, height - textHeight) }
  }

  function formatSelectedText(changes) {
    replace(selectedIndex, fitTextObject({ ...selected, ...changes }))
  }

  function chooseColor(value) {
    setColor(value)
    if (selected) replace(selectedIndex, { ...selected, color: value })
  }

  function finishText() {
    if (!textEdit) return
    const { object, index, value } = textEdit
    setTextEdit(null)
    const text = value.trim()
    if (!text) return
    const updated = fitTextObject({ ...object, text })
    if (index === null) add(updated)
    else replace(index, updated)
    setTool('select')
  }

  function editTextAt(event) {
    if (disabled || tool !== 'select') return
    const context = canvas.current.getContext('2d')
    const at = point(event)
    const index = layout.findLastIndex((object) => isHit(context, object, at))
    if (layout[index]?.type === 'text') beginText(layout[index], index)
  }

  function alignmentTargets(context, excluded) {
    const framePoints = alignmentPoints({ left: 0, top: 0, right: width, bottom: height })
    layout.forEach((object, index) => {
      if (excluded.has(index)) return
      const points = alignmentPoints(bounds(context, object))
      framePoints.x.push(...points.x)
      framePoints.y.push(...points.y)
    })
    return framePoints
  }

  function start(event) {
    if (disabled || !event.isPrimary || event.button !== 0) return
    event.currentTarget.focus({ preventScroll: true })
    if (textEdit) return
    const at = point(event)
    if (tool === 'seat') {
      placeSeat(at)
      return
    }
    if (tool === 'text') {
      event.preventDefault()
      const fontSize = clamp(Math.round(18 / scale), height, 10)
      const textWidth = clamp(Math.round(180 / scale), width, 10)
      if (!full) beginText({ type: 'text', x: clamp(at.x, width - textWidth), y: clamp(at.y, height - fontSize * 1.2), text: '', color, fontSize, textWidth })
      return
    }
    if (tool === 'circle' || tool === 'square' || tool === 'icon') {
      const size = clamp(Math.round(40 / scale), maximumSize, 10)
      add({
        type: tool, x: clamp(at.x - size / 2, width - size), y: clamp(at.y - size / 2, height - size), size, color,
        ...(tool === 'icon' && { symbol: iconSymbol }),
      })
      setTool('select')
      return
    }
    if (tool === 'line') {
      if (full) return
      setSelectedIndices([])
      gesture.current = { kind: 'line', start: at }
      setDraft({ type: 'line', ...at, x2: at.x, y2: at.y, color })
    } else {
      const ctx = canvas.current.getContext('2d')
      const multiSelect = event.shiftKey || event.ctrlKey || event.metaKey
      let resize = null
      if (!multiSelect && selected && (selected.size !== undefined || selected.type === 'text')) {
        const box = bounds(ctx, selected)
        const handleY = selected.type === 'text' ? (box.top + box.bottom) / 2 : box.bottom
        if (Math.hypot(at.x - box.right, at.y - handleY) <= Math.min(14, 8 / scale)) {
          resize = selected.type === 'text' ? 'text-width' : 'resize'
        }
      }
      const index = resize ? selectedIndex : layout.findLastIndex((object) => isHit(ctx, object, at))
      if (index < 0) {
        if (!multiSelect) setSelectedIndices([])
        gesture.current = { kind: 'marquee', start: at, previous: multiSelect ? selectedIndices : [] }
      } else if (multiSelect) {
        setSelectedIndices((current) => current.includes(index) ? current.filter((value) => value !== index) : [...current, index])
        return
      } else if (resize) {
        gesture.current = {
          kind: resize, index, object: selected, start: at,
          originalWidth: resize === 'text-width' ? textMetrics(ctx, selected).width : undefined,
          targets: alignmentTargets(ctx, new Set([index])),
        }
      } else {
        const indices = selectedIndices.includes(index) ? selectedIndices : [index]
        const originals = new Map(indices.map((value) => [value, layout[value]]))
        const box = groupBounds(ctx, [...originals.values()])
        const { left, top, right, bottom } = box
        setSelectedIndices(indices)
        gesture.current = {
          kind: 'move', start: at, originals, points: alignmentPoints(box),
          targets: alignmentTargets(ctx, originals),
          minX: -left,
          maxX: Math.max(0, width - right),
          minY: -top,
          maxY: Math.max(0, height - bottom),
        }
      }
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function updateGesture(event) {
    const action = gesture.current
    if (!action || !event.isPrimary) return
    const at = point(event)
    if (action.kind === 'line') {
      setDraft({ type: 'line', ...action.start, x2: at.x, y2: at.y, color })
    } else if (action.kind === 'marquee') {
      setMarquee(region(action.start, at))
    } else if (action.kind === 'text-width') {
      const { object, originalWidth } = action
      const maxWidth = width - object.x
      const rawWidth = clamp(originalWidth + at.x - action.start.x, maxWidth, 10)
      const x = snapGuide([object.x + rawWidth], action.targets.x, Math.min(24, 6 / scale), 10 - rawWidth, maxWidth - rawWidth)
      const textWidth = rawWidth + (x?.delta ?? 0)
      setGuides(x ? [{ axis: 'x', position: x.position }] : [])
      replace(action.index, fitTextObject({ ...object, textWidth }))
    } else if (action.kind === 'resize') {
      const { object } = action
      const maxSize = Math.min(width - object.x, height - object.y)
      const rawSize = clamp(object.size + Math.max(at.x - action.start.x, at.y - action.start.y), maxSize, 10)
      const threshold = Math.min(24, 6 / scale)
      const x = snapGuide([object.x + rawSize], action.targets.x, threshold, 10 - rawSize, maxSize - rawSize)
      const y = snapGuide([object.y + rawSize], action.targets.y, threshold, 10 - rawSize, maxSize - rawSize)
      const snap = x && y ? (Math.abs(x.delta) <= Math.abs(y.delta) ? x : y) : x ?? y
      const size = rawSize + (snap?.delta ?? 0)
      setGuides([
        ...(x && Math.abs(x.delta - snap.delta) < 0.01 ? [{ axis: 'x', position: x.position }] : []),
        ...(y && Math.abs(y.delta - snap.delta) < 0.01 ? [{ axis: 'y', position: y.position }] : []),
      ])
      replace(action.index, { ...object, size })
    } else {
      const rawX = clamp(at.x - action.start.x, action.maxX, action.minX)
      const rawY = clamp(at.y - action.start.y, action.maxY, action.minY)
      const threshold = Math.min(24, 6 / scale)
      const x = snapGuide(action.points.x.map((value) => value + rawX), action.targets.x, threshold, action.minX - rawX, action.maxX - rawX)
      const y = snapGuide(action.points.y.map((value) => value + rawY), action.targets.y, threshold, action.minY - rawY, action.maxY - rawY)
      const dx = rawX + (x?.delta ?? 0)
      const dy = rawY + (y?.delta ?? 0)
      setGuides([
        ...(x ? [{ axis: 'x', position: x.position }] : []),
        ...(y ? [{ axis: 'y', position: y.position }] : []),
      ])
      setLayout((items) => items.map((item, index) => action.originals.has(index)
        ? translate(action.originals.get(index), dx, dy) : item))
      setNotice('')
    }
  }

  function finish(event) {
    if (!event.isPrimary) return
    const action = gesture.current
    if (action?.kind === 'line') {
      const at = point(event)
      if (Math.hypot(at.x - action.start.x, at.y - action.start.y) >= 3) {
        add({ type: 'line', ...action.start, x2: at.x, y2: at.y, color })
      }
    } else if (action?.kind === 'marquee') {
      const ctx = canvas.current.getContext('2d')
      const rect = region(action.start, point(event))
      const indices = new Set(action.previous)
      layout.forEach((object, index) => {
        if (includes(rect, bounds(ctx, object))) indices.add(index)
      })
      setSelectedIndices([...indices])
    }
    gesture.current = null
    setDraft(null)
    setMarquee(null)
    setGuides([])
  }

  function removeSelected() {
    const removed = new Set(selectedIndices)
    setLayout((items) => items.filter((_, index) => !removed.has(index)))
    setSelectedIndices([])
    setNotice('')
  }

  function copySelected() {
    const selection = selectedIndices.toSorted((a, b) => a - b).map((index) => ({ ...layout[index] }))
    setClipboard(selection)
    setNotice('')
  }

  function pasteSelection() {
    if (layout.length + clipboard.length > objectLimit) {
      setNotice(`Pasting this selection would exceed the ${objectLimit}-element limit.`)
      return
    }
    const context = canvas.current.getContext('2d')
    const { left, top, right, bottom } = groupBounds(context, clipboard)
    const offset = 18
    const dx = right + offset <= width ? offset : -Math.min(offset, left)
    const dy = bottom + offset <= height ? offset : -Math.min(offset, top)
    const pasted = clipboard.map((object) => translate(object, dx, dy))
    setLayout((items) => [...items, ...pasted])
    setSelectedIndices(pasted.map((_, index) => layout.length + index))
    setClipboard(pasted)
    setTool('select')
    setNotice('')
  }

  function handleEditorShortcut(event) {
    if (disabled || previewing || exitDialog.current?.open || gesture.current || frameGesture.current || event.defaultPrevented || event.altKey ||
      event.target.matches('input, textarea, select, [contenteditable]')) return

    const key = event.key.toLowerCase()
    if (event.ctrlKey || event.metaKey) {
      if (event.shiftKey) return
      if ((key === 'b' || key === 'i') && selected?.type === 'text') {
        event.preventDefault()
        const property = key === 'b' ? 'bold' : 'italic'
        if (!event.repeat) formatSelectedText({ [property]: !selected[property] })
      } else if (key === 'c' && selectedIndices.length) {
        event.preventDefault()
        copySelected()
      } else if (key === 'v' && clipboard.length) {
        event.preventDefault()
        if (!event.repeat) pasteSelection()
      }
    } else if (directions[event.key] && selectedIndices.length) {
      event.preventDefault()
      const step = event.shiftKey ? 10 : 1
      const [x, y] = directions[event.key]
      const context = canvas.current.getContext('2d')
      const indices = new Set(selectedIndices)
      setLayout((items) => {
        const { left, top, right, bottom } = groupBounds(context, selectedIndices.map((index) => items[index]))
        const dx = clamp(x * step, Math.max(0, width - right), -left)
        const dy = clamp(y * step, Math.max(0, height - bottom), -top)
        return items.map((item, index) => indices.has(index) ? translate(item, dx, dy) : item)
      })
      setNotice('')
    } else if (!event.shiftKey && (key === 'delete' || key === 'backspace') && selectedIndices.length) {
      event.preventDefault()
      removeSelected()
    }
  }

  function requestExit() {
    if (saving) return
    if (dirty) {
      setError('')
      exitDialog.current.showModal()
    } else {
      editor.current.close()
    }
  }

  function discardAndExit() {
    setLayout(savedLayout)
    setFrame({ width: previewFrame.width, height: previewFrame.height })
    setSelectedIndices([])
    setTextEdit(null)
    setTool('select')
    setNotice('')
    setError('')
    exitDialog.current.close()
    editor.current.close()
  }

  async function uploadImage(event) {
    event.preventDefault()
    const form = event.currentTarget
    setUploading(true)
    setUploadError('')
    setUploadNotice('')
    try {
      const { data } = await axios.post(`/api/venues/${venueId}/floor-plan/image`, new FormData(form))
      setUploadedImage(data.floor_plan_image)
      setVenueSeats(data.no_of_seats)
      setShowUploaded(true)
      setUploadNotice('Uploaded floor plan image.')
      form.reset()
    } catch (failure) {
      const validation = failure.response?.data?.errors
      setUploadError(validation ? Object.values(validation).flat()[0]
        : 'Could not upload the image. Choose a PNG, JPEG or WebP file up to 2 MB.')
    } finally {
      setUploading(false)
    }
  }

  async function save(exitAfter = false) {
    setSaving(true)
    setNotice('')
    setError('')
    try {
      const preview = document.createElement('canvas')
      preview.width = width
      preview.height = height
      draw(preview, layout)
      const plan = { width, height, layout, preview_png: preview.toDataURL('image/png') }
      if (draftMode) {
        onDraftSave(plan)
        setSaved(plan)
        if (exitDialog.current.open) exitDialog.current.close()
        editor.current.close()
        return
      }
      const { data } = await axios.put(`/api/venues/${venueId}/floor-plan`, plan)
      setSaved(data.plan)
      setLayout(data.plan.layout)
      setShowUploaded(false)
      setVenueSeats(data.no_of_seats)
      setNotice(`Saved floor plan with ${data.no_of_seats} ${data.no_of_seats === 1 ? 'seat' : 'seats'}.`)
      if (exitAfter) {
        exitDialog.current.close()
        editor.current.close()
      }
    } catch (failure) {
      const validation = failure.response?.data?.errors
      setError(validation ? Object.values(validation).flat()[0] : 'Could not save the floor plan. Your edits are still on the canvas.')
    } finally {
      setSaving(false)
    }
  }

  return <div className={draftMode ? 'floor-plan-draft' : 'create-panel floor-plan'}>
    {draftMode ? <button type="button" onClick={openEditor}>{saved ? 'Edit Drawing' : 'Draw Floor Plan'}</button> : <>
    <header className="floor-plan-heading">
      <div><h2 id={id + "-plan"}>Floor plan</h2>
        {!loading && !loadFailed && <p>{saved || uploadedImage
          ? `${venueSeats} ${venueSeats === 1 ? 'seat' : 'seats'} recorded for this venue`
          : 'No floor plan saved yet.'}</p>}
      </div>
      <button className="primary" type="button" onClick={openEditor} disabled={disabled}>Edit fullscreen</button>
    </header>
    {loading && <p role="status">Loading floor plan…</p>}
    {loadFailed && <p role="alert">Could not load the floor plan. Refresh the page to try again.</p>}
    {saved && uploadedImage && <div className="actions floor-plan-sources" aria-label="Floor plan source">
      <button type="button" aria-pressed={showUploaded} onClick={() => setShowUploaded(true)}>Uploaded image</button>
      <button type="button" aria-pressed={!showUploaded} onClick={() => setShowUploaded(false)}>Website drawing</button>
    </div>}
    {uploadedImage && showUploaded && <img className="floor-preview-canvas" src={uploadedImage} alt="Uploaded venue floor plan" />}
    <canvas ref={previewCanvas} width={previewFrame.width} height={previewFrame.height} className="floor-preview-canvas"
      hidden={loading || loadFailed || (Boolean(uploadedImage) && showUploaded)} role="img" aria-label="Saved floor plan preview" />
    {!loading && !loadFailed && <form className="floor-plan-upload" onSubmit={uploadImage}>
      <fieldset disabled={disabled}>
        <legend>Upload a floor plan image</legend>
        <div className="floor-tools">
          <label>Image (PNG, JPEG or WebP, up to 2 MB)
            <input name="image" type="file" accept="image/png,image/jpeg,image/webp" required />
          </label>
          <label>Seat count (optional)
            <input name="no_of_seats" type="number" min="0" max="4294967295" step="1" />
          </label>
          <button className="primary" type="submit">{uploading ? 'Uploading…' : uploadedImage ? 'Replace image' : 'Upload image'}</button>
        </div>
      </fieldset>
      {uploadError && <p role="alert">{uploadError}</p>}
      {uploadNotice && <p role="status" className="notice">{uploadNotice}</p>}
    </form>}
    </>}
    <dialog ref={editor} className="floor-editor" aria-labelledby={id + "-editor"} onKeyDown={handleEditorShortcut} onCancel={(event) => {
      event.preventDefault()
      requestExit()
    }}>
    <div className="floor-editor-shell">
    <header className="floor-editor-heading">
      <div className="floor-editor-brand">
        <span className="floor-editor-mark"><img src="/logo-icon.png" alt="" /></span>
        <h2 id={id + "-editor"}>Floor Plan Drawing</h2>
      </div>
      <div className="floor-editor-actions">
        {dirty && <span className="floor-dirty" role="status">Unsaved changes</span>}
        <button type="button" onClick={requestExit} disabled={saving}>Exit</button>
        <button className="primary" type="button" onClick={() => save()} disabled={disabled}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" aria-pressed={previewing} onClick={() => setPreviewing((current) => !current)} disabled={disabled}>
          {previewing ? 'Back to drawing' : 'Preview'}
        </button>
      </div>
    </header>
    <fieldset className="floor-tools floor-zoom" aria-label="Zoom controls" disabled={disabled} hidden={previewing}>
      <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => zoomAt(stepZoom(zoom, -1))}>−</button>
      <output aria-label="Zoom level">{Math.round(zoom * 100)}%</output>
      <button type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => zoomAt(stepZoom(zoom, 1))}>+</button>
      <button type="button" onClick={resetZoom}>Reset to 100%</button>
      <span className="frame-size">{width} × {height}</span>
      <strong className="seat-count" aria-live="polite">{seatCount} {seatCount === 1 ? 'seat' : 'seats'}</strong>
    </fieldset>
    {(error || notice) && <div className="floor-editor-messages">
      {error && <p role="alert">{error}</p>}
      {notice && !previewing && <p className="notice" role="status">{notice}</p>}
    </div>}
    <div className="floor-draft-preview" hidden={!previewing}>
      <canvas ref={draftPreviewCanvas} width={width} height={height} role="img" aria-label="Floor plan preview" />
    </div>
    <div className="floor-editor-body" hidden={previewing}>
    <aside className="floor-palette" aria-label="Tools">
    <fieldset disabled={disabled}>
      <legend>Drawing Tools</legend>
      <div className="floor-tool-grid">
        {tools.map(([value, label]) => <button key={value} type="button" aria-pressed={tool === value}
          disabled={value !== 'select' && full} draggable={value === 'seat' && !disabled && !full}
          onDragStart={value === 'seat' ? (event) => {
            event.dataTransfer.setData('application/x-venue-seat', 'seat')
            event.dataTransfer.effectAllowed = 'copy'
          } : undefined}
          onClick={() => { setTool(value); setSelectedIndices([]); setError('') }}>
          <span aria-hidden="true">{toolMarks[value]}</span>{label}
        </button>)}
      </div>
      <div className="floor-tool-options">
        <div className="floor-icon-picker">
          <span className="floor-icon-label" id={id + '-icon-label'}>Event Icon</span>
          <details onKeyDown={(event) => {
            if (event.key !== 'Escape' || !event.currentTarget.open) return
            event.preventDefault()
            event.currentTarget.open = false
            event.currentTarget.querySelector('summary').focus()
          }}>
            <summary aria-labelledby={id + '-icon-label ' + id + '-icon-value'} aria-disabled={full}
              onClick={(event) => {
                if (full && !event.currentTarget.parentElement.open) event.preventDefault()
              }}>
              <span className="floor-icon-slot" aria-hidden="true">{tool === 'icon' ? eventIcons[iconSymbol]?.[1] : '◇'}</span>
              <span id={id + '-icon-value'}>{tool === 'icon' ? eventIcons[iconSymbol]?.[0] : 'Choose an Icon'}</span>
            </summary>
            <ul className="floor-icon-list">
              {Object.entries(eventIcons).map(([symbol, [label, glyph]]) => <li key={symbol}>
                <button type="button" disabled={full} aria-pressed={tool === 'icon' && iconSymbol === symbol}
                  onClick={(event) => {
                    setIconSymbol(symbol)
                    setTool('icon')
                    setSelectedIndices([])
                    const picker = event.currentTarget.closest('details')
                    picker.open = false
                    picker.querySelector('summary').focus()
                  }}>
                  <span className="floor-icon-slot" aria-hidden="true">{glyph}</span>
                  <span>{label}</span>
                </button>
              </li>)}
            </ul>
          </details>
        </div>
        <label>{selected?.type === 'text' ? 'Text Color' : 'Color'}
          <input type="color" value={selected?.color ?? color} onChange={(event) => chooseColor(event.target.value)} />
        </label>
        <div className="floor-palette-colors" aria-label="Preset colors" role="group">
          {palette.map(([name, value]) => <button key={value} type="button" aria-label={name} title={name}
            style={{ '--swatch': value }} aria-pressed={(selected?.color ?? color) === value} onClick={() => chooseColor(value)} />)}
        </div>
      </div>
    </fieldset>
    </aside>
      <div className="floor-workspace" ref={workspace} onPointerMove={(event) => {
        if (event.pointerType === 'mouse') lastWorkspacePointer.current = { x: event.clientX, y: event.clientY }
      }}>
      <div className="floor-stage">
      <div className="floor-frame" ref={floorFrame} style={{ width: width * scale }}>
      <canvas ref={canvas} width={width} height={height} className={`floor-canvas tool-${tool}`} aria-label="Floor plan drawing canvas" tabIndex={0}
        aria-keyshortcuts="Delete Backspace Control+C Control+V Meta+C Meta+V"
        onPointerDown={start} onDoubleClick={editTextAt} onPointerMove={updateGesture} onPointerUp={finish} onPointerCancel={() => {
          gesture.current = null
          setDraft(null)
          setMarquee(null)
          setGuides([])
        }} onDragOver={(event) => {
          if (!disabled && !full && event.dataTransfer.types.includes('application/x-venue-seat')) event.preventDefault()
        }} onDrop={(event) => {
          if (disabled || full || event.dataTransfer.getData('application/x-venue-seat') !== 'seat') return
          event.preventDefault()
          placeSeat(point(event))
        }} />
      {textEdit && <textarea ref={inlineText} className="floor-inline-text" aria-label="Edit label on canvas" maxLength={100} value={textEdit.value}
        style={{ left: textEdit.object.x * scale, top: textEdit.object.y * scale, color: textEdit.object.color,
          fontSize: Math.max(12, (textEdit.object.fontSize ?? 18) * scale),
          fontWeight: textEdit.object.bold ? 'bold' : 'normal', fontStyle: textEdit.object.italic ? 'italic' : 'normal',
          width: Math.max(45, (textEdit.object.textWidth ?? Math.min(220, width - textEdit.object.x)) * scale) }}
        onChange={(event) => setTextEdit({ ...textEdit, value: event.target.value })} onBlur={finishText} onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          const key = event.key.toLowerCase()
          const command = event.ctrlKey || event.metaKey
          if (command && (key === 'b' || key === 'i')) {
            event.preventDefault()
            const property = key === 'b' ? 'bold' : 'italic'
            if (!event.repeat) setTextEdit((current) => ({ ...current, object: { ...current.object, [property]: !current.object[property] } }))
          } else if (command && event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.blur()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            setTextEdit(null)
            requestAnimationFrame(() => canvas.current?.focus({ preventScroll: true }))
          }
        }} />}
      {Object.keys(frameEdges).map((edge) => <button key={edge} type="button" className={`frame-handle frame-handle-${edge}`} disabled={disabled}
        aria-label={`Resize floor from ${edge}`} onPointerDown={(event) => startFrameResize(event, edge)} onPointerMove={dragFrameHandle}
        onLostPointerCapture={() => {
          frameGesture.current = null
          setFrameDragScale(null)
        }} onKeyDown={(event) => resizeFrameWithKey(event, edge)} />)}
      </div>
      </div>
      </div>
    <aside className="floor-inspector" aria-label="Properties">
    <fieldset disabled={disabled}>
      <legend>Selection</legend>
      <div className="floor-tool-options">
        <label>Element
          <select value={selectedIndex ?? ''} onChange={(event) => {
            setTool('select')
            setSelectedIndices(event.target.value === '' ? [] : [Number(event.target.value)])
          }}>
            <option value="">{selectedIndices.length > 1 ? `${selectedIndices.length} elements selected` : 'No element selected'}</option>
            {layout.map((item, index) => <option key={index} value={index}>
              {item.type === 'seat' ? `Seat ${seatNumbers.get(index)}`
                : `${eventIcons[item.symbol]?.[0] ?? labels[item.type]} ${index + 1}${item.type === 'text' ? ` · ${item.text}` : ''}`}
            </option>)}
          </select>
        </label>
        {selected?.size !== undefined && <label>{selected.type === 'seat' ? 'Seat size' : 'Shape size'}
          <input type="range" min="10" max={maximumSize} step="0.1" value={selected.size}
            onChange={(event) => {
              const size = Number(event.target.value)
              replace(selectedIndex, resizeObject(selected, size, width, height))
            }} />
        </label>}
        {selected?.type === 'text' && <>
          <label>Font size (px)
            <input type="number" min="10" max={height} key={`font-${selectedIndex}-${selected.fontSize}`}
              defaultValue={selected.fontSize ?? 18} onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }} onBlur={(event) => {
                if (event.target.valueAsNumber > 0 && event.target.valueAsNumber !== (selected.fontSize ?? 18)) {
                  formatSelectedText({ fontSize: clamp(event.target.valueAsNumber, height, 10) })
                }
              }} />
          </label>
          <label>Text width (px)
            <input type="number" min="10" max={width} key={`text-width-${selectedIndex}-${selected.textWidth}`}
              defaultValue={selected.textWidth ?? ''} placeholder="Auto" onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }} onBlur={(event) => {
                if (event.target.valueAsNumber > 0 && event.target.valueAsNumber !== selected.textWidth) {
                  formatSelectedText({ textWidth: clamp(event.target.valueAsNumber, width, 10) })
                }
              }} />
          </label>
          <div className="actions">
            <button type="button" aria-pressed={!!selected.bold} aria-keyshortcuts="Control+B Meta+B"
              onClick={() => formatSelectedText({ bold: !selected.bold })}>Bold</button>
            <button type="button" aria-pressed={!!selected.italic} aria-keyshortcuts="Control+I Meta+I"
              onClick={() => formatSelectedText({ italic: !selected.italic })}>Italic</button>
          </div>
        </>}
      </div>
    </fieldset>
    <fieldset disabled={disabled}>
      <legend>Resize All by Type</legend>
      <div className="floor-tool-options">
        <label>Element type
          <select value={batchType} onChange={(event) => setBatchType(event.target.value)}>
            <option value="seat">Seat</option>
            <option value="circle">Circle</option>
            <option value="square">Square</option>
            <optgroup label="Event Icons">
              {Object.entries(eventIcons).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
            </optgroup>
          </select>
        </label>
        <label>Size (px)
          <input type="number" min="10" max={maximumSize} step="any" value={batchSize} onChange={(event) => setBatchSize(event.target.value)} />
        </label>
        <button type="button" onClick={applyBatchSize} disabled={!batchCount || !validBatchSize}>
          Apply to {batchCount} {batchCount === 1 ? 'element' : 'elements'}
        </button>
      </div>
    </fieldset>
    </aside>
    </div>
    <footer className="floor-editor-help" hidden={previewing}>
      {full ? 'The plan has reached the 750-element limit.' : tool === 'select'
        ? 'Ctrl/⌘-click to multi-select · Arrow keys to move · Drag to snap into alignment · Ctrl + scroll to zoom'
        : 'Drag to draw a line, or click to place an element. Ctrl/⌘ + Enter finishes editing text.'}
    </footer>
    </div>
    <dialog ref={exitDialog} className="floor-exit-dialog" aria-labelledby={id + "-exit"} onCancel={(event) => {
      event.stopPropagation()
      if (saving) event.preventDefault()
    }}>
      <h2 id={id + "-exit"}>Save changes before exiting?</h2>
      <p>Changes to the floor plan will be lost if you exit without saving.</p>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" onClick={() => exitDialog.current.close()} disabled={saving}>Keep editing</button>
        <button type="button" className="danger" onClick={discardAndExit} disabled={saving}>Exit without saving</button>
        <button type="button" className="primary" onClick={() => save(true)} disabled={saving}>{saving ? 'Saving…' : 'Save and exit'}</button>
      </div>
    </dialog>
    </dialog>
  </div>
}
