import './FileDropOverlay.css'

// 파일을 화면 위로 끌어왔을 때 화면 전체를 덮는 안내. FILE 생성·수정 화면이 함께 쓰고, 보여줄지는 useWindowFileDrop 이 정한다.
export default function FileDropOverlay() {
  return (
    <div className='fileDropOverlay' aria-hidden='true'>
      <span className='fileDropOverlay__plus' />
    </div>
  )
}
