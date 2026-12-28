import CreateGuide from './CreateGuide'

// 다크 영상은 Jitter 'FORM/FILE 데스크탑(used) - 다크'·'FORM/FILE 모바일(used) - 다크'에서 뽑았고, 프레임 구성은 라이트와 같다.
const ANIMATIONS = {
  light: {
    desktop: () => import('../../../assets/animations/file-create-guide.json'),
    mobile: () => import('../../../assets/animations/file-create-guide-mobile.json'),
  },
  dark: {
    desktop: () => import('../../../assets/animations/file-create-guide-dark.json'),
    mobile: () => import('../../../assets/animations/file-create-guide-mobile-dark.json'),
  },
}

export default function FileCreateGuide() {
  return (
    <CreateGuide
      animations={ANIMATIONS}
      label='엑셀 파일을 업로드하고 조회 정보와 표시할 항목을 선택한 뒤 조회 페이지를 생성하는 과정을 보여줍니다.'
    />
  )
}
