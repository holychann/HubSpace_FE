import { SHEET_CREATE_METHOD_COPY } from '../../../utils/sheetCopy.js'

// 빈 대시보드에서 고르는 생성 방식. 새 이벤트 메뉴(EventCreateModal)와 갈래와 순서가 같다.
export const CREATE_METHODS = [
  {
    type: 'form',
    path: '/newform',
    icon: 'create-event-link',
    title: 'Google Form으로 만들기',
    description: '응답이 조회 페이지에 자동 연결',
  },
  {
    type: 'sheet',
    path: '/newsheet',
    icon: 'create-event-sheet',
    ...SHEET_CREATE_METHOD_COPY,
  },
  {
    type: 'file',
    path: '/newcsv',
    icon: 'create-event-upload',
    title: '파일로 만들기',
    description: '가진 명단을 조회 페이지로',
  },
]
