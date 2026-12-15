function defineTemplate(
  framework: string,
  name: string,
  kind: 'blog' | 'docs',
) {
  const id = `${framework}-${kind}`
  return {
    id,
    framework,
    kind,
    name,
    repository: `pagescms/${id}-template`,
    logo: `/images/templates/${framework}.${framework === 'vuepress' ? 'png' : 'svg'}`,
  }
}

export const REPOSITORY_TEMPLATES = [
  defineTemplate('astro', 'Astro', 'blog'),
  defineTemplate('hugo', 'Hugo', 'blog'),
  defineTemplate('jekyll', 'Jekyll', 'blog'),
  defineTemplate('eleventy', 'Eleventy', 'blog'),
  defineTemplate('nextjs', 'Next.js', 'blog'),
  defineTemplate('nuxt', 'Nuxt Content', 'blog'),
  defineTemplate('sveltekit', 'SvelteKit', 'blog'),
  defineTemplate('docusaurus', 'Docusaurus', 'docs'),
  defineTemplate('vitepress', 'VitePress', 'docs'),
  defineTemplate('vuepress', 'VuePress', 'docs'),
  defineTemplate('gatsby', 'Gatsby', 'blog'),
  defineTemplate('zola', 'Zola', 'blog'),
] as const

export type RepositoryTemplate = (typeof REPOSITORY_TEMPLATES)[number]

export function findRepositoryTemplate(value: unknown) {
  return REPOSITORY_TEMPLATES.find(
    (item) => item.id === value || item.framework === value,
  )
}

const statePrefix = 'template-'

export function installationState(starter: RepositoryTemplate) {
  return statePrefix + starter.id
}

export function selectTemplate(search: Record<string, unknown>, id?: string) {
  const next = { ...search, template: id }
  // Consume only our installation state so closing the dialog survives reload.
  if (
    typeof search.state === 'string' &&
    search.state.startsWith(statePrefix)
  ) {
    return { ...next, state: undefined }
  }
  return next
}

// GitHub returns the installation URL's state to the app's setup URL.
// It can only select a known template. It never establishes account access.
export function templateSearch(search: Record<string, unknown>): {
  template?: string
} {
  const { state, template } = search
  const returned =
    typeof state === 'string' && state.startsWith(statePrefix)
      ? state.slice(statePrefix.length)
      : undefined
  return { template: findRepositoryTemplate(template ?? returned)?.id }
}
