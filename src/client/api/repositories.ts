import type { RepositoryAccount } from '#/server/repository/repositories'
import type { copyTemplate } from '#/server/services/dashboard'
import { apiMutation } from '#/client/api/index'

export const copyRepositoryTemplate = apiMutation<
  {
    account: RepositoryAccount
    name: string
    template: string
    private: boolean
  },
  Awaited<ReturnType<typeof copyTemplate>>
>('/api/repositories')
