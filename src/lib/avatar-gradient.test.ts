import { expect, it } from 'vitest'
import { getAvatarGradient } from './avatar-gradient'

it('matches the Classy avatar palette for stable, normalized identities', () => {
  expect(getAvatarGradient(' Editor@Example.COM ')).toEqual(
    getAvatarGradient('editor@example.com'),
  )
  expect(getAvatarGradient('editor@example.com').backgroundImage).toBe(
    'linear-gradient(135deg, hsl(181 95% 50%), hsl(301 95% 50%))',
  )
  expect(getAvatarGradient('山田@example.com').backgroundImage).toBe(
    'linear-gradient(135deg, hsl(230 95% 50%), hsl(350 95% 50%))',
  )
})
