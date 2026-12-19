import { useEffect, useRef, useState } from 'react'

function CoverEditor({ item, onSave, onCancel }) {
  const canvasRef = useRef(null)
  const isDrawing = useRef(false)
  const [backgroundColor, setBackgroundColor] = useState(
    item.cover_background_color || '#1E1E1E',
  )
  const [titleText, setTitleText] = useState(item.cover_title_text || '')
  const [brushColor, setBrushColor] = useState('#F4EFE4')
  const [hasDrawing, setHasDrawing] = useState(Boolean(item.cover_shapes?.[0]))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const savedDrawing = item.cover_shapes?.[0]
    if (!savedDrawing || !canvasRef.current) return

    const image = new Image()
    image.onload = () => {
      const canvas = canvasRef.current
      const context = canvas?.getContext('2d')
      if (context && canvas) {
        context.clearRect(0, 0, canvas.width, canvas.height)
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        setHasDrawing(true)
      }
    }
    image.src = savedDrawing
  }, [item.id, item.cover_shapes])

  function getCanvasPoint(event) {
    const canvas = canvasRef.current
    const bounds = canvas.getBoundingClientRect()

    return {
      x: (event.clientX - bounds.left) * (canvas.width / bounds.width),
      y: (event.clientY - bounds.top) * (canvas.height / bounds.height),
    }
  }

  function startDrawing(event) {
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    const point = getCanvasPoint(event)

    canvas.setPointerCapture(event.pointerId)
    context.beginPath()
    context.moveTo(point.x, point.y)
    context.strokeStyle = brushColor
    context.lineWidth = 8
    context.lineCap = 'round'
    context.lineJoin = 'round'
    isDrawing.current = true
    setHasDrawing(true)
  }

  function draw(event) {
    if (!isDrawing.current) return

    const context = canvasRef.current.getContext('2d')
    const point = getCanvasPoint(event)
    context.lineTo(point.x, point.y)
    context.stroke()
  }

  function stopDrawing() {
    isDrawing.current = false
  }

  function clearDrawing() {
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    context.clearRect(0, 0, canvas.width, canvas.height)
    setHasDrawing(false)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)

    try {
      const drawing = hasDrawing ? canvasRef.current.toDataURL('image/png') : null
      await onSave({
        cover_background_color: backgroundColor,
        cover_title_text: titleText,
        cover_shapes: drawing ? [drawing] : [],
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="cover-editor" onSubmit={handleSubmit}>
      <h3>Paint your cover</h3>

      <div
        className="cover-preview"
        style={{ backgroundColor }}
      >
        <canvas
          ref={canvasRef}
          className="cover-canvas"
          width={600}
          height={400}
          aria-label="Draw on your movie cover with your mouse or finger"
          onPointerDown={startDrawing}
          onPointerMove={draw}
          onPointerUp={stopDrawing}
          onPointerCancel={stopDrawing}
        />
        <strong className="cover-preview-title">
          {titleText.trim() || item.movie.title}
        </strong>
      </div>

      <div className="cover-tools">
        <label>
          Background
          <input
            type="color"
            value={backgroundColor}
            onChange={(event) => setBackgroundColor(event.target.value)}
          />
        </label>
        <label>
          Brush color
          <input
            type="color"
            value={brushColor}
            onChange={(event) => setBrushColor(event.target.value)}
          />
        </label>
        <button type="button" className="button button-quiet" onClick={clearDrawing}>
          Clear drawing
        </button>
      </div>

      <label className="cover-title-field">
        Cover title
        <input
          type="text"
          maxLength={255}
          value={titleText}
          onChange={(event) => setTitleText(event.target.value)}
          placeholder={item.movie.title}
        />
      </label>

      <div className="cover-editor-actions">
        <button type="button" className="button button-quiet" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button button-primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save cover'}
        </button>
      </div>
    </form>
  )
}

export default CoverEditor
