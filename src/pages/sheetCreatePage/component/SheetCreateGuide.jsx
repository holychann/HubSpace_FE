import CreateGuide from '../../csvCreatePage/component/CreateGuide'

// 홈의 방식 소개(HomeMethods)와 같은 영상이다. Jitter 'SHEET 데스크탑, 모바일 (초안)'에서 뽑았고, 다크의 프레임 구성은 라이트와 같다.
const ANIMATIONS = {
  light: {
    desktop: () => import('../../../assets/animations/sheet-create-guide.json'),
    mobile: () => import('../../../assets/animations/sheet-create-guide-mobile.json'),
  },
  dark: {
    desktop: () => import('../../../assets/animations/sheet-create-guide-dark.json'),
    mobile: () => import('../../../assets/animations/sheet-create-guide-mobile-dark.json'),
  },
}

export default function SheetCreateGuide() {
  return (
    <CreateGuide
      animations={ANIMATIONS}
      label='구글 스프레드시트를 골라 연결하고, 시트를 고친 뒤 시트 내용 반영 버튼을 눌러 신청자가 보는 조회 결과를 바꾸는 과정을 보여줍니다.'
    />
  )
}
