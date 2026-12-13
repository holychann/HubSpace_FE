import { useEffect, useEffectEvent, useState } from 'react'
import { toast } from 'sonner'

// 텍스트·링크 드래그는 types 에 'Files' 가 없다.
const isFileDrag = (e) => Array.from(e.dataTransfer?.types ?? []).includes('Files')

/**
 * 화면 어디에 파일을 끌어다 놓아도 첨부되게 한다. FILE 생성·수정 화면이 함께 쓴다.
 * 놓은 파일은 서버에 보내지 않고 onFile 로 넘기기만 한다. 폴더와 여러 파일은 받지 않는다.
 * @param {{ disabled?: boolean, onFile: (file: File) => void }} options
 *   disabled: 저장 중이거나 모달이 떠 있을 때처럼 받지 않을 때 true. 그동안에도 브라우저가 파일을 여는 것은 막는다.
 * @returns {boolean} 드롭 안내(FileDropOverlay)를 보여줄지
 */
export function useWindowFileDrop({ disabled = false, onFile }) {
  const [isDragging, setIsDragging] = useState(false)

  const handleFiles = useEffectEvent((dataTransfer) => {
    if (disabled) return

    const { files, items } = dataTransfer
    if (files.length === 0) return

    if (files.length > 1) {
      toast.error('파일은 한 번에 하나만 첨부해주세요.')
      return
    }

    if (items?.[0]?.webkitGetAsEntry?.()?.isDirectory) {
      toast.error('폴더는 첨부할 수 없습니다. 엑셀 파일을 놓아주세요.')
      return
    }

    onFile(files[0])
  })

  const isDisabled = useEffectEvent(() => disabled)

  useEffect(() => {
    // 하위 요소 사이를 이동할 때마다 enter/leave 가 쌍으로 발생하므로 깊이를 세어 오버레이 깜빡임을 막는다.
    let dragDepth = 0

    const resetDrag = () => {
      dragDepth = 0
      setIsDragging(false)
    }

    const handleDragEnter = (e) => {
      if (!isFileDrag(e)) return
      e.preventDefault()
      dragDepth += 1
      setIsDragging(true)
    }

    const handleDragOver = (e) => {
      if (!isFileDrag(e)) return
      // 기본 동작(브라우저가 파일을 여는 것)을 막아야 drop 이 발생한다.
      e.preventDefault()
      e.dataTransfer.dropEffect = isDisabled() ? 'none' : 'copy'
    }

    const handleDragLeave = (e) => {
      if (!isFileDrag(e)) return
      dragDepth = Math.max(0, dragDepth - 1)
      if (dragDepth === 0) setIsDragging(false)
    }

    const handleDrop = (e) => {
      if (!isFileDrag(e)) return
      e.preventDefault()
      resetDrag()
      handleFiles(e.dataTransfer)
    }

    window.addEventListener('dragenter', handleDragEnter)
    window.addEventListener('dragover', handleDragOver)
    window.addEventListener('dragleave', handleDragLeave)
    window.addEventListener('drop', handleDrop)

    return () => {
      window.removeEventListener('dragenter', handleDragEnter)
      window.removeEventListener('dragover', handleDragOver)
      window.removeEventListener('dragleave', handleDragLeave)
      window.removeEventListener('drop', handleDrop)
    }
  }, [])

  // 끄는 도중에 받을 수 없게 되면 안내도 함께 감춘다.
  return isDragging && !disabled
}
