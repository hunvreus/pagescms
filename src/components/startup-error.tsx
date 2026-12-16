import { isLocale, localeCookie, preferredLocale } from '#/i18n/locale'
import type { Locale } from '#/i18n/locale'
import { Button } from '#/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#/components/ui/empty'
import appCss from '../styles.css?url'

// This recovery page must work when the translation chunks themselves fail.
const messages = {
  en: {
    session: {
      title: 'Could not check your session',
      description: 'Reload the page to try signing in again.',
    },
    title: 'Could not start the app',
    description:
      'Some application files could not be loaded. Check your connection and reload the page.',
    reload: 'Reload page',
  },
  de: {
    session: {
      title: 'Die Sitzung konnte nicht überprüft werden',
      description:
        'Laden Sie die Seite neu, um die Anmeldung erneut zu versuchen.',
    },
    title: 'Die App konnte nicht gestartet werden',
    description:
      'Einige Dateien der App konnten nicht geladen werden. Prüfen Sie Ihre Internetverbindung und laden Sie die Seite neu.',
    reload: 'Seite neu laden',
  },
  ja: {
    session: {
      title: 'セッションを確認できませんでした',
      description: 'ページを再読み込みして、もう一度ログインしてください。',
    },
    title: 'アプリを起動できませんでした',
    description:
      'アプリに必要なファイルを読み込めませんでした。ネットワーク接続を確認してページを再読み込みしてください。',
    reload: 'ページを再読み込み',
  },
  fr: {
    session: {
      title: 'Impossible de vérifier votre session',
      description: 'Rechargez la page pour réessayer de vous connecter.',
    },
    title: 'Impossible de démarrer l’application',
    description:
      'Certains fichiers de l’application n’ont pas pu être chargés. Vérifiez votre connexion et rechargez la page.',
    reload: 'Recharger la page',
  },
  es: {
    session: {
      title: 'No se pudo comprobar tu sesión',
      description:
        'Vuelve a cargar la página para intentar iniciar sesión de nuevo.',
    },
    title: 'No se pudo iniciar la aplicación',
    description:
      'No se pudieron cargar algunos archivos de la aplicación. Comprueba la conexión y vuelve a cargar la página.',
    reload: 'Volver a cargar la página',
  },
  'pt-BR': {
    session: {
      title: 'Não foi possível verificar sua sessão',
      description: 'Recarregue a página para tentar entrar novamente.',
    },
    title: 'Não foi possível iniciar o aplicativo',
    description:
      'Não foi possível carregar alguns arquivos do aplicativo. Verifique sua conexão e recarregue a página.',
    reload: 'Recarregar página',
  },
  'zh-CN': {
    session: {
      title: '无法验证您的会话',
      description: '请重新加载页面，然后再次尝试登录。',
    },
    title: '无法启动应用',
    description: '部分应用文件加载失败。请检查网络连接，然后重新加载页面。',
    reload: '重新加载页面',
  },
} satisfies Record<
  Locale,
  {
    title: string
    description: string
    reload: string
    session: { title: string; description: string }
  }
>

export class SessionLoadError extends Error {}

// Session failure happens before the root loader can select a language.
function sessionLocale() {
  let preference: string | undefined
  try {
    preference = document.cookie
      .split('; ')
      .find((item) => item.startsWith(localeCookie + '='))
      ?.split('=')[1]
  } catch {
    // The recovery screen must still work with cookies blocked.
  }
  return preferredLocale(undefined, preference, navigator.language) ?? 'en'
}

export function StartupError({ error }: { error: unknown }) {
  const sessionFailed = error instanceof SessionLoadError
  const language = document.documentElement.lang
  const locale = sessionFailed
    ? sessionLocale()
    : isLocale(language)
      ? language
      : 'en'
  const text = sessionFailed ? messages[locale].session : messages[locale]
  return (
    <html lang={locale}>
      <head>
        <title>{text.title} | Pages CMS</title>
        <link rel="stylesheet" href={appCss} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <main className="flex min-h-svh items-center justify-center p-4 md:p-6">
          <Empty className="max-w-sm">
            <EmptyHeader>
              <EmptyTitle>{text.title}</EmptyTitle>
              <EmptyDescription>{text.description}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                size="sm"
                variant="outline"
                onClick={() => window.location.reload()}
              >
                {messages[locale].reload}
              </Button>
            </EmptyContent>
          </Empty>
        </main>
      </body>
    </html>
  )
}
