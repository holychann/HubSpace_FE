import { lazy } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import AdminLayout from './layout/AdminLayout'
import HomePage from '../pages/homePage/entry/HomePage'
import CookiePage from '../pages/cookiePage/entry/cookiePage'
import DashBoardPage from '../pages/dashBoardPage/entry/DashBoardPage'
import ClosedEventsPage from '../pages/closedEventsPage/entry/ClosedEventsPage'
import CsvCreatePage from '../pages/csvCreatePage/entry/CsvCreatePage'
import CsvDetailPage from '../pages/csvDetailPage/entry/CsvDetailPage'
import FormCreatePage from '../pages/formCreatePage/entry/FormCreatePage'
import FormDetailPage from '../pages/formDetailPage/entry/FormDetailPage'
import SheetCreatePage from '../pages/sheetCreatePage/entry/SheetCreatePage'
import SheetDetailPage from '../pages/sheetDetailPage/entry/SheetDetailPage'
import UserDetailPage from '../pages/userDetailPage/entry/UserDetailPage'
import UserResultPage from '../pages/userResultPage/entry/UserResultPage'
import PolicyPage from '../pages/policyPage/entry/PolicyPage'
import ContactPage from '../pages/contactPage/entry/ContactPage'
import GuidePage from '../pages/guidePage/entry/GuidePage'
import SeoController from './seo/SeoController'
import AuthGate from './authGate/AuthGate'
import FooterLayout from './footer/FooterLayout'
import ServiceAdminGate from './serviceAdmin/ServiceAdminGate'

// 서비스 관리 화면은 관리자만 쓰므로 주 묶음에 넣지 않는다. ServiceAdminGate 가 관리자를 확인한 뒤에 내려받는다.
const ServiceAdminLayout = lazy(() => import('./serviceAdmin/ServiceAdminLayout'))
const ServiceAdminOverviewPage = lazy(() => import('../pages/serviceAdminPage/entry/ServiceAdminOverviewPage'))
const ServiceAdminPagesPage = lazy(() => import('../pages/serviceAdminPage/entry/ServiceAdminPagesPage'))
const ServiceAdminPageDetailPage = lazy(
  () => import('../pages/serviceAdminPage/entry/ServiceAdminPageDetailPage'),
)
const ServiceAdminMembersPage = lazy(() => import('../pages/serviceAdminPage/entry/ServiceAdminMembersPage'))
const ServiceAdminMemberDetailPage = lazy(
  () => import('../pages/serviceAdminPage/entry/ServiceAdminMemberDetailPage'),
)
const ServiceAdminLogsPage = lazy(() => import('../pages/serviceAdminPage/entry/ServiceAdminLogsPage'))

export const AppRouter = createBrowserRouter([
  {
    element: <SeoController />,
    children: [
      // 공개 홈 (로그인 버튼 포함). 자체 푸터가 있어 공통 푸터를 붙이지 않는다.
      {
        path: '/',
        element: <HomePage />,
      },
      {
        path: '/login',
        element: <Navigate to='/' replace />,
      },

      // 공통 푸터를 붙이는 화면
      {
        element: <FooterLayout />,
        children: [
          // 소셜 로그인 후 쿠키 페이지
          {
            path: '/cookie',
            element: <CookiePage />,
          },

          // 검색/결과 페이지 (로그인 여부 확인 optional)
          { path: '/search', element: <UserDetailPage /> },
          { path: '/result', element: <UserResultPage /> },
          { path: '/privacy', element: <PolicyPage type='privacy' /> },
          { path: '/terms', element: <PolicyPage type='terms' /> },
          { path: '/contact', element: <ContactPage /> },
          { path: '/guide', element: <GuidePage /> },

          // AdminLayout 하위 페이지
          {
            path: '/',
            element: (
              <AuthGate>
                <AdminLayout />
              </AuthGate>
            ),
            children: [
              { path: 'dashboard', element: <DashBoardPage /> },
              { path: 'dashboard/closed', element: <ClosedEventsPage /> },
              { path: 'newcsv', element: <CsvCreatePage /> },
              { path: 'newform', element: <FormCreatePage /> },
              { path: 'newsheet', element: <SheetCreatePage /> },
              { path: 'editcsv/:id', element: <CsvDetailPage /> },
              { path: 'editform/:id', element: <FormDetailPage /> },
              { path: 'editsheet/:id', element: <SheetDetailPage /> },
            ],
          },
        ],
      },
      // 서비스 관리(관리자 전용). 없는 하위 주소는 현황으로 보낸다.
      {
        path: '/admin',
        element: (
          <AuthGate>
            <ServiceAdminGate>
              <ServiceAdminLayout />
            </ServiceAdminGate>
          </AuthGate>
        ),
        children: [
          { index: true, element: <ServiceAdminOverviewPage /> },
          { path: 'pages', element: <ServiceAdminPagesPage /> },
          { path: 'pages/:id', element: <ServiceAdminPageDetailPage /> },
          { path: 'members', element: <ServiceAdminMembersPage /> },
          { path: 'members/:id', element: <ServiceAdminMemberDetailPage /> },
          { path: 'logs', element: <ServiceAdminLogsPage /> },
          { path: '*', element: <Navigate to='/admin' replace /> },
        ],
      },
      {
        path: '*',
        element: <HomePage />,
      },
    ],
  },
])

export default AppRouter
