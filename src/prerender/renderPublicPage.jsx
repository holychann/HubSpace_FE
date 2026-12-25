import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import appStyles from '../App.module.css'
import Footer from '../components/footer/Footer'
import ContactPage from '../pages/contactPage/entry/ContactPage'
import GuidePage from '../pages/guidePage/entry/GuidePage'
import HomePage from '../pages/homePage/entry/HomePage'

// AppRouter 는 읽는 순간 브라우저 주소를 찾으므로 쓰지 않고, 같은 화면을 여기서 다시 짝짓는다.
const SCREENS = {
  '/': <HomePage />,
  '/guide': (
    <>
      <GuidePage />
      <Footer />
    </>
  ),
  '/contact': (
    <>
      <ContactPage />
      <Footer />
    </>
  ),
}

// scripts/prerender.js 가 빌드 때 부른다. 크롤러가 읽을 글이고, 사람에게는 보이지 않는다.
// 'loading' 이면 App.module.css 가 화면을 숨기고, 앱이 켜지면 React 가 이 내용을 통째로 바꿔 그린다.
// 테마·로그인 상태·화면 폭을 빌드 때는 알 수 없어서, 이어서 쓰지(hydrate) 않고 새로 그린다.
export const renderPublicPage = (path) =>
  renderToString(
    <StaticRouter location={path}>
      <div className={appStyles.app} data-font-status='loading'>
        {SCREENS[path]}
      </div>
    </StaticRouter>,
  )

export const appClassName = appStyles.app
