import type { en } from '../en'
import { auth } from './auth'
import { common } from './common'
import { cook } from './cook'
import { groups } from './groups'
import { ingredients } from './ingredients'
import { nav } from './nav'
import { pdf } from './pdf'
import { plan } from './plan'
import { recipes } from './recipes'
import { settings } from './settings'
import { shopping } from './shopping'

export const es: typeof en = {
  common,
  nav,
  auth,
  recipes,
  cook,
  ingredients,
  shopping,
  plan,
  groups,
  settings,
  pdf,
}
