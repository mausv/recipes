import { relations, sql } from 'drizzle-orm'
import {
  type AnySQLiteColumn,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

const nowMs = sql`(cast(unixepoch('subsecond') * 1000 as integer))`

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID())

const createdAt = () => integer('created_at', { mode: 'timestamp_ms' }).default(nowMs).notNull()

const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp_ms' })
    .default(nowMs)
    .$onUpdate(() => new Date())
    .notNull()

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).default(false).notNull(),
  image: text('image'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: createdAt(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_userId_idx').on(table.userId)]
)

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    password: text('password'),
    createdAt: createdAt(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('account_userId_idx').on(table.userId)]
)

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)]
)

export const jwks = sqliteTable('jwks', {
  id: text('id').primaryKey(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
  alg: text('alg'),
  crv: text('crv'),
})

export const oauthClient = sqliteTable(
  'oauth_client',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull().unique(),
    clientSecret: text('client_secret'),
    clientDiscoveryId: text('client_discovery_id'),
    disabled: integer('disabled', { mode: 'boolean' }).default(false),
    skipConsent: integer('skip_consent', { mode: 'boolean' }),
    enableEndSession: integer('enable_end_session', { mode: 'boolean' }),
    subjectType: text('subject_type'),
    scopes: text('scopes', { mode: 'json' }),
    clientCredentialsScopes: text('client_credentials_scopes', { mode: 'json' }).default([]),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }),
    name: text('name'),
    uri: text('uri'),
    icon: text('icon'),
    contacts: text('contacts', { mode: 'json' }),
    tos: text('tos'),
    policy: text('policy'),
    softwareId: text('software_id'),
    softwareVersion: text('software_version'),
    softwareStatement: text('software_statement'),
    redirectUris: text('redirect_uris', { mode: 'json' }).notNull(),
    postLogoutRedirectUris: text('post_logout_redirect_uris', { mode: 'json' }),
    backchannelLogoutUri: text('backchannel_logout_uri'),
    backchannelLogoutSessionRequired: integer('backchannel_logout_session_required', {
      mode: 'boolean',
    }),
    tokenEndpointAuthMethod: text('token_endpoint_auth_method'),
    applicationType: text('application_type'),
    jwks: text('jwks'),
    jwksUri: text('jwks_uri'),
    grantTypes: text('grant_types', { mode: 'json' }),
    responseTypes: text('response_types', { mode: 'json' }),
    requirePKCE: integer('require_pkce', { mode: 'boolean' }),
    dpopBoundAccessTokens: integer('dpop_bound_access_tokens', { mode: 'boolean' }).default(false),
    referenceId: text('reference_id'),
    metadata: text('metadata', { mode: 'json' }),
  },
  (table) => [index('oauthClient_userId_idx').on(table.userId)]
)

export const oauthResource = sqliteTable('oauth_resource', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull().unique(),
  name: text('name').notNull(),
  accessTokenTtl: integer('access_token_ttl'),
  refreshTokenTtl: integer('refresh_token_ttl'),
  signingAlgorithm: text('signing_algorithm'),
  signingKeyId: text('signing_key_id'),
  allowedScopes: text('allowed_scopes', { mode: 'json' }),
  customClaims: text('custom_claims', { mode: 'json' }),
  dpopBoundAccessTokensRequired: integer('dpop_bound_access_tokens_required', {
    mode: 'boolean',
  }).default(false),
  disabled: integer('disabled', { mode: 'boolean' }).default(false),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }),
  policyVersion: integer('policy_version').default(1),
  metadata: text('metadata', { mode: 'json' }),
})

export const oauthClientResource = sqliteTable(
  'oauth_client_resource',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    resourceId: text('resource_id')
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: 'cascade' }),
    metadata: text('metadata', { mode: 'json' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    uniqueIndex('oauthClientResource_clientId_resourceId_uidx').on(
      table.clientId,
      table.resourceId
    ),
    index('oauthClientResource_clientId_idx').on(table.clientId),
    index('oauthClientResource_resourceId_idx').on(table.resourceId),
  ]
)

export const oauthRefreshToken = sqliteTable(
  'oauth_refresh_token',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => session.id, { onDelete: 'set null' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources', { mode: 'json' }),
    requestedUserInfoClaims: text('requested_user_info_claims', { mode: 'json' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    revoked: integer('revoked', { mode: 'timestamp_ms' }),
    rotatedAt: integer('rotated_at', { mode: 'timestamp_ms' }),
    rotationReplayResponse: text('rotation_replay_response'),
    rotationReplayExpiresAt: integer('rotation_replay_expires_at', { mode: 'timestamp_ms' }),
    authTime: integer('auth_time', { mode: 'timestamp_ms' }),
    confirmation: text('confirmation', { mode: 'json' }),
    scopes: text('scopes', { mode: 'json' }).notNull(),
  },
  (table) => [
    index('oauthRefreshToken_clientId_idx').on(table.clientId),
    index('oauthRefreshToken_sessionId_idx').on(table.sessionId),
    index('oauthRefreshToken_userId_idx').on(table.userId),
    index('oauthRefreshToken_authorizationCodeId_idx').on(table.authorizationCodeId),
  ]
)

export const oauthAccessToken = sqliteTable(
  'oauth_access_token',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => session.id, { onDelete: 'set null' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources', { mode: 'json' }),
    requestedUserInfoClaims: text('requested_user_info_claims', { mode: 'json' }),
    refreshId: text('refresh_id').references(() => oauthRefreshToken.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    revoked: integer('revoked', { mode: 'timestamp_ms' }),
    confirmation: text('confirmation', { mode: 'json' }),
    scopes: text('scopes', { mode: 'json' }).notNull(),
  },
  (table) => [
    index('oauthAccessToken_clientId_idx').on(table.clientId),
    index('oauthAccessToken_sessionId_idx').on(table.sessionId),
    index('oauthAccessToken_userId_idx').on(table.userId),
    index('oauthAccessToken_authorizationCodeId_idx').on(table.authorizationCodeId),
    index('oauthAccessToken_refreshId_idx').on(table.refreshId),
  ]
)

export const oauthConsent = sqliteTable(
  'oauth_consent',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    resources: text('resources', { mode: 'json' }),
    requestedUserInfoClaims: text('requested_user_info_claims', { mode: 'json' }),
    scopes: text('scopes', { mode: 'json' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('oauthConsent_clientId_idx').on(table.clientId),
    index('oauthConsent_userId_idx').on(table.userId),
  ]
)

export const oauthClientAssertion = sqliteTable('oauth_client_assertion', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
})

export const apiKey = sqliteTable(
  'api_key',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    keyHash: text('key_hash').notNull().unique(),
    createdAt: createdAt(),
    lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }),
  },
  (table) => [index('api_key_user_idx').on(table.userId)]
)

export const ingredient = sqliteTable('ingredient', {
  id: id(),
  name: text('name').notNull(),
  brand: text('brand'),
  category: text('category'),
  kcal: real('kcal').notNull(),
  protein: real('protein').notNull(),
  carbs: real('carbs').notNull(),
  fat: real('fat').notNull(),
  fiber: real('fiber'),
  density: real('density').default(1).notNull(),
  source: text('source', { enum: ['manual', 'off', 'usda'] })
    .default('manual')
    .notNull(),
  sourceId: text('source_id'),
  createdById: text('created_by_id')
    .notNull()
    .references(() => user.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const ingredientUnit = sqliteTable(
  'ingredient_unit',
  {
    id: id(),
    ingredientId: text('ingredient_id')
      .notNull()
      .references(() => ingredient.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    grams: real('grams').notNull(),
  },
  (table) => [uniqueIndex('ingredient_unit_ingredient_name_idx').on(table.ingredientId, table.name)]
)

export const recipe = sqliteTable('recipe', {
  id: id(),
  title: text('title').notNull(),
  description: text('description'),
  servings: integer('servings').default(1).notNull(),
  cookedWeightGrams: real('cooked_weight_grams'),
  tags: text('tags', { mode: 'json' }).$type<string[]>().default([]).notNull(),
  coverImageId: text('cover_image_id').references((): AnySQLiteColumn => image.id, {
    onDelete: 'set null',
  }),
  coverFocusX: integer('cover_focus_x').default(50).notNull(),
  coverFocusY: integer('cover_focus_y').default(50).notNull(),
  createdById: text('created_by_id')
    .notNull()
    .references(() => user.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const recipeIngredient = sqliteTable(
  'recipe_ingredient',
  {
    id: id(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    ingredientId: text('ingredient_id')
      .notNull()
      .references(() => ingredient.id, { onDelete: 'restrict' }),
    quantity: real('quantity').notNull(),
    unit: text('unit').notNull(),
    grams: real('grams').notNull(),
    groupName: text('group_name'),
    position: integer('position').notNull(),
  },
  (table) => [index('recipe_ingredient_recipe_idx').on(table.recipeId)]
)

export const recipeStep = sqliteTable(
  'recipe_step',
  {
    id: id(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    imageId: text('image_id').references(() => image.id, { onDelete: 'set null' }),
    imageFocusX: integer('image_focus_x').default(50).notNull(),
    imageFocusY: integer('image_focus_y').default(50).notNull(),
    position: integer('position').notNull(),
  },
  (table) => [index('recipe_step_recipe_idx').on(table.recipeId)]
)

export const image = sqliteTable('image', {
  id: id(),
  recipeId: text('recipe_id').references((): AnySQLiteColumn => recipe.id, {
    onDelete: 'cascade',
  }),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  createdAt: createdAt(),
})

export const recipeComment = sqliteTable(
  'recipe_comment',
  {
    id: id(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    createdAt: createdAt(),
  },
  (table) => [index('recipe_comment_recipe_idx').on(table.recipeId)]
)

export const recipeNote = sqliteTable(
  'recipe_note',
  {
    id: id(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('recipe_note_recipe_user_idx').on(table.recipeId, table.userId)]
)

export const recipeFavorite = sqliteTable(
  'recipe_favorite',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex('recipe_favorite_user_recipe_idx').on(table.userId, table.recipeId)]
)

export const recipeCook = sqliteTable(
  'recipe_cook',
  {
    id: id(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    cookedOn: text('cooked_on').notNull(),
    rating: integer('rating'),
    note: text('note'),
    createdAt: createdAt(),
  },
  (table) => [index('recipe_cook_recipe_idx').on(table.recipeId)]
)

export const group = sqliteTable('group', {
  id: id(),
  name: text('name').notNull(),
  createdById: text('created_by_id')
    .notNull()
    .references(() => user.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const groupMember = sqliteTable(
  'group_member',
  {
    id: id(),
    groupId: text('group_id')
      .notNull()
      .references(() => group.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['admin', 'member'] }).notNull(),
    joinedAt: integer('joined_at', { mode: 'timestamp_ms' }).default(nowMs).notNull(),
  },
  (table) => [
    uniqueIndex('group_member_group_user_idx').on(table.groupId, table.userId),
    index('group_member_user_idx').on(table.userId),
  ]
)

export const groupInvite = sqliteTable(
  'group_invite',
  {
    id: id(),
    groupId: text('group_id')
      .notNull()
      .references(() => group.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    createdById: text('created_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (table) => [index('group_invite_group_idx').on(table.groupId)]
)

export const recipeShare = sqliteTable(
  'recipe_share',
  {
    id: id(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    groupId: text('group_id')
      .notNull()
      .references(() => group.id, { onDelete: 'cascade' }),
    sharedById: text('shared_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('recipe_share_recipe_group_idx').on(table.recipeId, table.groupId),
    index('recipe_share_group_idx').on(table.groupId),
  ]
)

export const recipePublicLink = sqliteTable('recipe_public_link', {
  id: id(),
  recipeId: text('recipe_id')
    .notNull()
    .unique()
    .references(() => recipe.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  createdById: text('created_by_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
})

export const mealPlanEntry = sqliteTable(
  'meal_plan_entry',
  {
    id: id(),
    groupId: text('group_id')
      .notNull()
      .references(() => group.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    slot: text('slot', { enum: ['breakfast', 'lunch', 'dinner', 'snack'] }).notNull(),
    recipeId: text('recipe_id').references(() => recipe.id, { onDelete: 'set null' }),
    servings: real('servings'),
    note: text('note'),
    position: integer('position').notNull(),
    createdById: text('created_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [index('meal_plan_entry_group_date_idx').on(table.groupId, table.date)]
)

export const shoppingItem = sqliteTable(
  'shopping_item',
  {
    id: id(),
    groupId: text('group_id')
      .notNull()
      .references(() => group.id, { onDelete: 'cascade' }),
    ingredientId: text('ingredient_id').references(() => ingredient.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    grams: real('grams'),
    quantity: real('quantity'),
    unit: text('unit'),
    recipeId: text('recipe_id').references(() => recipe.id, { onDelete: 'set null' }),
    checked: integer('checked', { mode: 'boolean' }).default(false).notNull(),
    createdAt: createdAt(),
  },
  (table) => [index('shopping_item_group_idx').on(table.groupId)]
)

export const pantryItem = sqliteTable(
  'pantry_item',
  {
    id: id(),
    groupId: text('group_id')
      .notNull()
      .references(() => group.id, { onDelete: 'cascade' }),
    ingredientId: text('ingredient_id')
      .notNull()
      .references(() => ingredient.id, { onDelete: 'cascade' }),
    grams: real('grams'),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('pantry_item_group_ingredient_idx').on(table.groupId, table.ingredientId)]
)

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  apiKeys: many(apiKey),
  oauthClients: many(oauthClient),
  oauthRefreshTokens: many(oauthRefreshToken),
  oauthAccessTokens: many(oauthAccessToken),
  oauthConsents: many(oauthConsent),
  ingredients: many(ingredient),
  recipes: many(recipe),
  comments: many(recipeComment),
  notes: many(recipeNote),
  favorites: many(recipeFavorite),
  cooks: many(recipeCook),
  groupMemberships: many(groupMember),
}))

export const sessionRelations = relations(session, ({ one, many }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
  oauthRefreshTokens: many(oauthRefreshToken),
  oauthAccessTokens: many(oauthAccessToken),
}))

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}))

export const oauthClientRelations = relations(oauthClient, ({ one, many }) => ({
  user: one(user, { fields: [oauthClient.userId], references: [user.id] }),
  oauthClientResources: many(oauthClientResource),
  oauthRefreshTokens: many(oauthRefreshToken),
  oauthAccessTokens: many(oauthAccessToken),
  oauthConsents: many(oauthConsent),
}))

export const oauthResourceRelations = relations(oauthResource, ({ many }) => ({
  oauthClientResources: many(oauthClientResource),
}))

export const oauthClientResourceRelations = relations(oauthClientResource, ({ one }) => ({
  oauthClient: one(oauthClient, {
    fields: [oauthClientResource.clientId],
    references: [oauthClient.clientId],
  }),
  oauthResource: one(oauthResource, {
    fields: [oauthClientResource.resourceId],
    references: [oauthResource.identifier],
  }),
}))

export const oauthRefreshTokenRelations = relations(oauthRefreshToken, ({ one, many }) => ({
  oauthClient: one(oauthClient, {
    fields: [oauthRefreshToken.clientId],
    references: [oauthClient.clientId],
  }),
  session: one(session, { fields: [oauthRefreshToken.sessionId], references: [session.id] }),
  user: one(user, { fields: [oauthRefreshToken.userId], references: [user.id] }),
  oauthAccessTokens: many(oauthAccessToken),
}))

export const oauthAccessTokenRelations = relations(oauthAccessToken, ({ one }) => ({
  oauthClient: one(oauthClient, {
    fields: [oauthAccessToken.clientId],
    references: [oauthClient.clientId],
  }),
  session: one(session, { fields: [oauthAccessToken.sessionId], references: [session.id] }),
  user: one(user, { fields: [oauthAccessToken.userId], references: [user.id] }),
  oauthRefreshToken: one(oauthRefreshToken, {
    fields: [oauthAccessToken.refreshId],
    references: [oauthRefreshToken.id],
  }),
}))

export const oauthConsentRelations = relations(oauthConsent, ({ one }) => ({
  oauthClient: one(oauthClient, {
    fields: [oauthConsent.clientId],
    references: [oauthClient.clientId],
  }),
  user: one(user, { fields: [oauthConsent.userId], references: [user.id] }),
}))

export const apiKeyRelations = relations(apiKey, ({ one }) => ({
  user: one(user, { fields: [apiKey.userId], references: [user.id] }),
}))

export const ingredientRelations = relations(ingredient, ({ one, many }) => ({
  createdBy: one(user, { fields: [ingredient.createdById], references: [user.id] }),
  units: many(ingredientUnit),
  recipeIngredients: many(recipeIngredient),
  shoppingItems: many(shoppingItem),
  pantryItems: many(pantryItem),
}))

export const ingredientUnitRelations = relations(ingredientUnit, ({ one }) => ({
  ingredient: one(ingredient, {
    fields: [ingredientUnit.ingredientId],
    references: [ingredient.id],
  }),
}))

export const recipeRelations = relations(recipe, ({ one, many }) => ({
  createdBy: one(user, { fields: [recipe.createdById], references: [user.id] }),
  coverImage: one(image, {
    fields: [recipe.coverImageId],
    references: [image.id],
    relationName: 'recipeCoverImage',
  }),
  images: many(image, { relationName: 'recipeImages' }),
  ingredients: many(recipeIngredient),
  steps: many(recipeStep),
  comments: many(recipeComment),
  notes: many(recipeNote),
  favorites: many(recipeFavorite),
  cooks: many(recipeCook),
  shoppingItems: many(shoppingItem),
  shares: many(recipeShare),
  mealPlanEntries: many(mealPlanEntry),
}))

export const recipeIngredientRelations = relations(recipeIngredient, ({ one }) => ({
  recipe: one(recipe, { fields: [recipeIngredient.recipeId], references: [recipe.id] }),
  ingredient: one(ingredient, {
    fields: [recipeIngredient.ingredientId],
    references: [ingredient.id],
  }),
}))

export const recipeStepRelations = relations(recipeStep, ({ one }) => ({
  recipe: one(recipe, { fields: [recipeStep.recipeId], references: [recipe.id] }),
  image: one(image, { fields: [recipeStep.imageId], references: [image.id] }),
}))

export const imageRelations = relations(image, ({ one }) => ({
  recipe: one(recipe, {
    fields: [image.recipeId],
    references: [recipe.id],
    relationName: 'recipeImages',
  }),
}))

export const recipeCommentRelations = relations(recipeComment, ({ one }) => ({
  recipe: one(recipe, { fields: [recipeComment.recipeId], references: [recipe.id] }),
  user: one(user, { fields: [recipeComment.userId], references: [user.id] }),
}))

export const recipeNoteRelations = relations(recipeNote, ({ one }) => ({
  recipe: one(recipe, { fields: [recipeNote.recipeId], references: [recipe.id] }),
  user: one(user, { fields: [recipeNote.userId], references: [user.id] }),
}))

export const recipeFavoriteRelations = relations(recipeFavorite, ({ one }) => ({
  recipe: one(recipe, { fields: [recipeFavorite.recipeId], references: [recipe.id] }),
  user: one(user, { fields: [recipeFavorite.userId], references: [user.id] }),
}))

export const recipeCookRelations = relations(recipeCook, ({ one }) => ({
  recipe: one(recipe, { fields: [recipeCook.recipeId], references: [recipe.id] }),
  user: one(user, { fields: [recipeCook.userId], references: [user.id] }),
}))

export const groupRelations = relations(group, ({ one, many }) => ({
  createdBy: one(user, { fields: [group.createdById], references: [user.id] }),
  members: many(groupMember),
  invites: many(groupInvite),
  recipeShares: many(recipeShare),
  shoppingItems: many(shoppingItem),
  pantryItems: many(pantryItem),
  mealPlanEntries: many(mealPlanEntry),
}))

export const groupMemberRelations = relations(groupMember, ({ one }) => ({
  group: one(group, { fields: [groupMember.groupId], references: [group.id] }),
  user: one(user, { fields: [groupMember.userId], references: [user.id] }),
}))

export const groupInviteRelations = relations(groupInvite, ({ one }) => ({
  group: one(group, { fields: [groupInvite.groupId], references: [group.id] }),
  createdBy: one(user, { fields: [groupInvite.createdById], references: [user.id] }),
}))

export const recipeShareRelations = relations(recipeShare, ({ one }) => ({
  recipe: one(recipe, { fields: [recipeShare.recipeId], references: [recipe.id] }),
  group: one(group, { fields: [recipeShare.groupId], references: [group.id] }),
  sharedBy: one(user, { fields: [recipeShare.sharedById], references: [user.id] }),
}))

export const mealPlanEntryRelations = relations(mealPlanEntry, ({ one }) => ({
  group: one(group, { fields: [mealPlanEntry.groupId], references: [group.id] }),
  recipe: one(recipe, { fields: [mealPlanEntry.recipeId], references: [recipe.id] }),
  createdBy: one(user, { fields: [mealPlanEntry.createdById], references: [user.id] }),
}))

export const shoppingItemRelations = relations(shoppingItem, ({ one }) => ({
  group: one(group, { fields: [shoppingItem.groupId], references: [group.id] }),
  ingredient: one(ingredient, {
    fields: [shoppingItem.ingredientId],
    references: [ingredient.id],
  }),
  recipe: one(recipe, { fields: [shoppingItem.recipeId], references: [recipe.id] }),
}))

export const pantryItemRelations = relations(pantryItem, ({ one }) => ({
  group: one(group, { fields: [pantryItem.groupId], references: [group.id] }),
  ingredient: one(ingredient, { fields: [pantryItem.ingredientId], references: [ingredient.id] }),
}))
