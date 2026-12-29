const SITE_URL = 'https://listtofind.com'

// 검색에 공개하는 화면. 여기에 없는 주소는 모두 noindex 다.
// SeoController 가 화면을 옮길 때, scripts/prerender.js 가 빌드에서 화면별 HTML(file)을 만들 때 함께 쓴다.
// 화면을 더하면 public/sitemap.xml 과 Amplify 의 경로 규칙도 함께 고친다.
// 홈의 설명은 index.html 에 적혀 있어 여기에 두지 않는다.
export const PUBLIC_PAGES = [
  {
    path: '/',
    url: `${SITE_URL}/`,
    file: 'index.html',
    title: 'ListToFind | 반복되는 조회 문의, 링크 하나로 끝내요',
  },
  {
    path: '/guide',
    url: `${SITE_URL}/guide`,
    file: 'guide.html',
    title: '이용 방법 - ListToFind',
    description:
      'Google Forms로 신청을 받거나 Google 스프레드시트를 연결하거나 엑셀 명단을 올려 조회 페이지를 만들고, 신청자에게 조회용 링크를 공유하는 방법을 단계별로 안내합니다.',
  },
  {
    path: '/contact',
    url: `${SITE_URL}/contact`,
    file: 'contact.html',
    title: '문의하기 - ListToFind',
    description:
      '어떤 방식으로 만들지, 신청자가 다른 사람의 정보를 볼 수 있는지, 조회 페이지가 언제까지 열려 있는지 등 자주 묻는 질문의 답과 문의 이메일을 안내합니다.',
  },
]

export const findPublicPage = (pathname) => PUBLIC_PAGES.find((page) => page.path === pathname)
