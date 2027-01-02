import { EmbedsSchema } from './embeds'
import { isColorFormat, parseColor } from '#/shared/color'
import { SiteSettings, SitePage, SiteBinding } from './site'
import { timezoneIssue } from '#/lib/date-field'
import { isRecord } from '#/shared/json'
import { filenamePathIssue, filenameTemplatePath } from '#/lib/content-filename'
import { ICON_NAME_PATTERN } from '#/lib/icon-name'
import { configurationNameIssues } from '#/shared/configuration-names'
import { RepositoryI18nSchema, ContentI18nSchema } from '#/lib/i18n-schema'
import { normalizeConfiguration } from '#/shared/configuration'
/**
 * The Zod schema for the configuration file. Used in the settings editor.
 *
 * Look at the `lib/config.ts` file to understand how we use this schema.
 */

import { z } from 'zod'
import type { ZodType } from 'zod'

import { normalizeGitPath } from '#/shared/git-path'
import { parseMediaMaxSize } from '#/lib/media-size'
import { customFieldDefinition } from '#/fields/registry'
import clientDeployment from '#pagescms/deployment/client'
import type { ConfigurationSchemaContribution } from '#/plugins/client'

const fieldTypes = new Set([
  'boolean',
  'code',
  'date',
  'file',
  'image',
  'number',
  'reference',
  'rich-text',
  'select',
  'string',
  'text',
  'color',
  'uuid',
])

function hasLocalization(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasLocalization)
  if (!isRecord(value)) return false
  if (value.i18n !== undefined || value.localized !== undefined) return true
  if (
    ['content', 'items', 'fields', 'blocks'].some((key) =>
      hasLocalization(value[key]),
    )
  )
    return true
  return (
    isRecord(value.components) &&
    Object.values(value.components).some(hasLocalization)
  )
}

export function configurationLocalizationIssue(configuration: unknown) {
  if (!hasLocalization(configuration)) return undefined
  try {
    normalizeConfiguration(configuration)
    return undefined
  } catch (error) {
    return {
      code: 'custom' as const,
      message:
        error instanceof Error
          ? error.message
          : 'Invalid localization configuration',
      path: ['i18n'],
    }
  }
}

// Source validation applies runtime checks to the authored configuration.
const configurationShapeSchemas = new WeakMap<ZodType, ZodType>()

export function configurationShapeSchema(schema: ZodType) {
  return configurationShapeSchemas.get(schema) ?? schema
}

function isSafeGitPath(value: string) {
  try {
    normalizeGitPath(value)
    return true
  } catch {
    return false
  }
}

const ConfigurationIconSchema = z
  .string()
  .regex(ICON_NAME_PATTERN, {
    message:
      "'icon' must be a Hugeicons name, with or without the Icon suffix (e.g. News01 or News01Icon).",
  })
  .optional()

const ActionSchema = z
  .object({
    name: z
      .string({
        error: (issue) =>
          issue.input === undefined
            ? "'name' is required."
            : "'name' must be a string.",
      })
      .regex(/^[a-zA-Z0-9-_]+$/, {
        message: "'name' must be alphanumeric with dashes and underscores.",
      }),
    label: z.string({
      error: (issue) =>
        issue.input === undefined
          ? "'label' is required."
          : "'label' must be a string.",
    }),
    icon: ConfigurationIconSchema,
    workflow: z.string({
      error: (issue) =>
        issue.input === undefined
          ? "'workflow' is required."
          : "'workflow' must be a string.",
    }),
    ref: z
      .string({
        message: "'ref' must be a string.",
      })
      .optional(),
    cancelable: z
      .boolean({
        message: "'cancelable' must be a boolean.",
      })
      .optional(),
    scope: z
      .enum(['collection', 'entry', 'sidebar', 'overview'], {
        message:
          "'scope' must be 'collection', 'entry', 'sidebar', or 'overview'.",
      })
      .optional(),
    confirm: z
      .union([
        z.boolean({
          message: "'confirm' must be a boolean or an object.",
        }),
        z
          .object({
            title: z.string().optional(),
            message: z.string().optional(),
            button: z.string().optional(),
          })
          .strict(),
      ])
      .optional(),
    fields: z
      .array(
        z
          .object({
            name: z
              .string({
                error: (issue) =>
                  issue.input === undefined
                    ? "'fields[].name' is required."
                    : "'fields[].name' must be a string.",
              })
              .regex(/^[a-zA-Z0-9-_]+$/, {
                message:
                  "'fields[].name' must be alphanumeric with dashes and underscores.",
              }),
            label: z.string({
              error: (issue) =>
                issue.input === undefined
                  ? "'fields[].label' is required."
                  : "'fields[].label' must be a string.",
            }),
            type: z.enum(['text', 'textarea', 'select', 'checkbox', 'number'], {
              message:
                "'fields[].type' must be 'text', 'textarea', 'select', 'checkbox', or 'number'.",
            }),
            required: z.boolean().optional(),
            default: z.union([z.string(), z.number(), z.boolean()]).optional(),
            options: z
              .array(
                z
                  .object({
                    label: z.string(),
                    value: z.string(),
                  })
                  .strict(),
              )
              .optional(),
          })
          .strict()
          .superRefine((field, ctx) => {
            if (
              field.type === 'select' &&
              (!field.options || field.options.length === 0)
            ) {
              ctx.addIssue({
                code: 'custom',
                message: "'fields[].options' is required for select fields.",
                path: ['options'],
              })
            }
            if (field.type !== 'select' && field.options) {
              ctx.addIssue({
                code: 'custom',
                message:
                  "'fields[].options' is only allowed for select fields.",
                path: ['options'],
              })
            }
          }),
        {
          message: "'fields' must be an array of action field definitions.",
        },
      )
      .optional(),
  })
  .strict()

const CommitTemplatesSchema = z
  .object({
    create: z
      .string({
        message: "'create' must be a string.",
      })
      .optional(),
    update: z
      .string({
        message: "'update' must be a string.",
      })
      .optional(),
    delete: z
      .string({
        message: "'delete' must be a string.",
      })
      .optional(),
    rename: z
      .string({
        message: "'rename' must be a string.",
      })
      .optional(),
  })
  .strict()

const CommitIdentitySchema = z.enum(['app', 'user'], {
  message: "'identity' must be either 'app' or 'user'.",
})

// Media configuration object schema (for single object)
const MediaMaxSizeSchema = z
  .union([z.number(), z.string()], {
    message:
      "'maxsize' must be a positive integer or size string such as 500KB or 2MB.",
  })
  .superRefine((value, ctx) => {
    try {
      parseMediaMaxSize(value)
    } catch (error) {
      ctx.addIssue({
        code: 'custom',
        message:
          error instanceof Error
            ? error.message
            : "'maxsize' must be a positive integer or size string such as 500KB or 2MB.",
      })
    }
  })

const MediaConfigObject = z
  .object({
    input: z
      .string({
        message: "'input' is required.",
      })
      .regex(/^(?:[^/](?:.*[^/])?)?$/, {
        message:
          "'input' must be a valid relative path (no leading or trailing slash).",
      })
      .refine(isSafeGitPath, {
        message: "'input' cannot escape the repository root.",
      }),
    output: z
      .string({
        message: "'output' is required.",
      })
      .regex(/^(?:\/?[^/](?:.*[^/])?|\/?)$/, {
        message: "'output' must be a valid path with no trailing slash.",
      }),
    path: z
      .string()
      .regex(/^(?:[^/](?:.*[^/])?)?$/, {
        message:
          "'path' must be a valid relative path (no leading or trailing slash).",
      })
      .refine(isSafeGitPath, {
        message: "'path' cannot escape the repository root.",
      })
      .optional(),
    extensions: z
      .array(
        z.string({
          message: "Entries in the 'extensions' array must be strings.",
        }),
        {
          message: "'extensions' must be an array of strings.",
        },
      )
      .optional(),
    categories: z
      .array(
        z.enum(
          [
            'image',
            'document',
            'video',
            'audio',
            'compressed',
            'code',
            'font',
            'spreadsheet',
          ],
          {
            message:
              "Entries in the 'categories' array must be 'image', 'document', 'video', 'audio', 'compressed', 'code', 'font', or 'spreadsheet'.",
          },
        ),
        {
          message: "'categories' must be an array of strings.",
        },
      )
      .optional(),
    rename: z
      .union([
        z.boolean({
          message: "'rename' must be a boolean, 'safe', or 'random'.",
        }),
        z.enum(['safe', 'random'], {
          message: "'rename' must be a boolean, 'safe', or 'random'.",
        }),
      ])
      .optional(),
    commit: z
      .object(
        {
          templates: CommitTemplatesSchema.optional(),
          identity: CommitIdentitySchema.optional(),
        },
        {
          message: "'commit' must be an object.",
        },
      )
      .optional(),
    name: z.string().optional(),
    label: z.string().optional(),
    icon: ConfigurationIconSchema,
    maxsize: MediaMaxSizeSchema.optional(),
    actions: z
      .array(ActionSchema, {
        message: "'actions' must be an array of action definitions.",
      })
      .optional(),
  })
  .strict()

const CollapsibleSchema = z.union([
  z.boolean(),
  z.object(
    {
      collapsed: z.boolean().optional(),
      summary: z.string().optional(),
    },
    {
      message:
        "'collapsible' must be either a boolean or an object with 'collapsed' and 'summary' properties.",
    },
  ),
])

// Schema for list attribute (used in both field and content entries)
const ListSchema = z.union([
  z.boolean(),
  z
    .object(
      {
        min: z
          .number()
          .min(0, "'min' must be a positive integer (minimum 0).")
          .optional(),
        max: z
          .number()
          .min(1, "'max' must be a positive integer (minimum 1).")
          .optional(),
        collapsible: CollapsibleSchema.optional(),
      },
      {
        message:
          "'list' must be either a boolean or an object with 'min' and 'max' properties.",
      },
    )
    .strict(),
])

const FilenameConfigurationSchema = z.union([
  z.string({
    message: "'filename' must be a string or an object.",
  }),
  z
    .object(
      {
        template: z.string({
          error: (issue) =>
            issue.input === undefined
              ? "'template' is required."
              : "'template' must be a string.",
        }),
        field: z
          .union([
            z.boolean({
              message: "'field' must be a boolean or 'create'.",
            }),
            z.enum(['create'], {
              message: "'field' must be a boolean or 'create'.",
            }),
          ])
          .optional(),
      },
      {
        message:
          "'filename' object must contain 'template' and optionally 'field'.",
      },
    )
    .strict(),
])

const ContentOperationsSchema = z
  .object({
    create: z
      .boolean({
        message: "'operations.create' must be a boolean.",
      })
      .optional(),
    rename: z
      .boolean({
        message: "'operations.rename' must be a boolean.",
      })
      .optional(),
    delete: z
      .boolean({
        message: "'operations.delete' must be a boolean.",
      })
      .optional(),
  })
  .strict()

// Generator for Field Object Schema (components do not have a `name` field)
const generateFieldObjectSchema = (
  isComponent?: boolean,
  isBlock?: boolean,
): z.ZodType => {
  let baseObjectSchema = {
    label: z
      .union([
        z.literal(false),
        z.string({
          message: "'label' must be a string or 'false'.",
        }),
      ])
      .optional(),
    description: z.string().optional().nullable(),
    component: z
      .string({
        error: "'component' must be a string.",
      })
      .regex(/^[a-zA-Z0-9-_]+$/, {
        message:
          'Component key must be alphanumeric with dashes and underscores.',
      })
      .optional(),
    default: z.any().nullable().optional(),
    localized: z.boolean().optional(),
    fields: z
      .array(
        z.lazy(() => generateFieldObjectSchema()),
        { message: "'fields' must be an array of field definitions." },
      )
      .optional(),
  }

  if (!isComponent) {
    baseObjectSchema = {
      ...{
        preview: SiteBinding.optional(),
        name: z
          .string({
            error: (issue) =>
              issue.input === undefined
                ? "'name' is required."
                : "'name' must be a string.",
          })
          .regex(/^[a-zA-Z0-9-_]+$/, {
            message: "'name' must be alphanumeric with dashes and underscores.",
          }),
      },
      ...baseObjectSchema,
    }
  }

  if (!isBlock) {
    baseObjectSchema = {
      ...{
        type: z
          .string({
            error: "'type' must be a string.",
          })
          .min(1, { message: "'type' cannot be empty." })
          .refine(
            (val) =>
              fieldTypes.has(val) ||
              ['object', 'block'].includes(val) ||
              Boolean(customFieldDefinition(val)),
            {
              message: "'type' must be a valid field type.",
              path: ['type'],
            },
          )
          .optional(),
        list: ListSchema.optional(),
        collapsible: CollapsibleSchema.optional(),
        hidden: z
          .boolean({
            message: "'hidden' must be a boolean.",
          })
          .optional()
          .nullable(),
        readonly: z
          .boolean({
            message: "'readonly' must be a boolean.",
          })
          .optional()
          .nullable(),
        required: z
          .boolean({
            message: "'required' must be a boolean.",
          })
          .optional()
          .nullable(),
        pattern: z
          .union([
            z.string({
              message: "'pattern' must be a valid regex string.",
            }),
            z
              .object(
                {
                  regex: z.string({
                    error: (issue) =>
                      issue.input === undefined
                        ? "'regex' is required."
                        : "'regex' must be a valid regex string.",
                  }),
                  message: z
                    .string({
                      message: "'message' must be a string.",
                    })
                    .optional(),
                },
                {
                  message:
                    "'pattern' must be a string (regex) or an object with 'regex' and optionally 'message' properties.",
                },
              )
              .strict(),
          ])
          .optional(),
        options: z
          .object({
            allowCreate: z.boolean().optional(),
            maxsize: MediaMaxSizeSchema.optional(),
            preserve: z
              .array(
                z.union([
                  z.literal('hugo-shortcodes'),
                  z
                    .object({
                      start: z.string().min(1),
                      end: z.string().min(1),
                    })
                    .strict(),
                ]),
              )
              .optional(),
            snippets: z
              .array(
                z
                  .object({
                    label: z.string().trim().min(1),
                    source: z
                      .string()
                      .refine(
                        (value) => value.trim().length > 0,
                        'Snippet source cannot be empty.',
                      ),
                    format: z.enum(['html', 'markdown']).optional(),
                  })
                  .strict(),
              )
              .optional(),
            html: z
              .object({
                embeds: EmbedsSchema.optional(),
                keep: z.array(z.string().min(1)).optional(),
                strip: z.array(z.string().min(1)).optional(),
                drop: z.array(z.string().min(1)).optional(),
                attributes: z
                  .array(z.string().regex(/^[a-z][a-z0-9-]*$/))
                  .optional(),
              })
              .strict()
              .optional(),
          })
          .loose()
          .optional()
          .nullable(),
        blocks: z
          .array(
            z.lazy(() => generateFieldObjectSchema(false, true)),
            { message: "'blocks' must be an array of field definitions." },
          )
          .optional(),
        blockKey: z
          .string({
            message: "'blockKey' must be a string.",
          })
          .min(1, {
            message: "'blockKey' cannot be empty.",
          })
          .optional(),
      },
      ...baseObjectSchema,
    }
  }

  return z.lazy(() =>
    z
      .object(baseObjectSchema)
      .strict()
      .superRefine((data: unknown, ctx: z.RefinementCtx) => {
        if (!isRecord(data)) return
        if (!isBlock) {
          const hasType = data.type !== undefined
          const hasComponent = data.component !== undefined
          if (hasType === hasComponent) {
            ctx.addIssue({
              code: 'custom',
              message: "Field must have exactly one of 'type' or 'component'.",
              path: ['type', 'component'],
            })
          }
        }

        if (
          data.type === 'color' &&
          !customFieldDefinition('color') &&
          isRecord(data.options)
        ) {
          const { alpha, presets, format } = data.options
          if (format !== undefined && !isColorFormat(format))
            ctx.addIssue({
              code: 'custom',
              path: ['options', 'format'],
              message: "'format' must be hex, rgb, hsl, hsv, oklch or oklab.",
            })
          if (alpha !== undefined && typeof alpha !== 'boolean')
            ctx.addIssue({
              code: 'custom',
              path: ['options', 'alpha'],
              message: "'alpha' must be a boolean.",
            })
          if (
            presets !== undefined &&
            (!Array.isArray(presets) ||
              !presets.every((color) => parseColor(color, alpha === true)))
          )
            ctx.addIssue({
              code: 'custom',
              path: ['options', 'presets'],
              message:
                "'presets' must be a list of valid colors for this field.",
            })
        }

        if (data.type === 'block' && data.blocks === undefined) {
          ctx.addIssue({
            code: 'custom',
            message: "Fields with type 'block' must have a 'blocks' attribute.",
            path: ['blocks'],
          })
        }

        if (
          data.collapsible !== undefined &&
          (data.list || (data.type !== 'object' && !data.component))
        ) {
          ctx.addIssue({ code: 'unrecognized_keys', keys: ['collapsible'] })
        }

        if (data.type === 'object' && data.fields === undefined) {
          ctx.addIssue({
            code: 'custom',
            message:
              "Fields with type 'object' must have a 'fields' attribute.",
            path: ['fields'],
          })
        }

        if (
          isBlock &&
          data.fields === undefined &&
          data.component === undefined
        ) {
          ctx.addIssue({
            code: 'custom',
            message:
              "Blocks must have a 'fields' attribute or inherit one from a component.",
            path: ['fields', 'component'],
          })
        }

        if (data.type === 'date' && isRecord(data.options)) {
          const message = timezoneIssue(data.options)
          if (message)
            ctx.addIssue({
              code: 'custom',
              message,
              path: ['options', 'timezone'],
            })
        }
        if (data.blockKey !== undefined && data.type !== 'block') {
          ctx.addIssue({
            code: 'custom',
            message:
              "'blockKey' attribute is only valid when 'type' is 'block'.",
            path: ['blockKey'],
          })
        }

        if (
          isRecord(data.options) &&
          data.options.maxsize !== undefined &&
          typeof data.type === 'string' &&
          !['image', 'file', 'rich-text'].includes(data.type)
        ) {
          ctx.addIssue({
            code: 'custom',
            message:
              "'maxsize' option is only valid on 'image', 'file', and 'rich-text' fields.",
            path: ['options', 'maxsize'],
          })
        }
      }),
  )
}

const ContentLeafSchema = z
  .object({
    name: z
      .string({
        error: (issue) =>
          issue.input === undefined
            ? "'name' is required."
            : "'name' must be a string.",
      })
      .regex(/^[a-zA-Z0-9-_]+$/, {
        message: "'name' must be alphanumeric with dashes and underscores.",
      }),
    label: z.string().optional(),
    icon: ConfigurationIconSchema,
    description: z.string().optional().nullable(),
    site: SitePage.optional(),
    type: z.enum(['collection', 'file'], {
      error: (issue) =>
        issue.input === undefined
          ? "'type' is required."
          : "'type' must be either 'collection' or 'file'.",
    }),
    path: z
      .string({
        error: (issue) =>
          issue.input === undefined
            ? "'path' is required."
            : "'path' must be a string.",
      })
      .regex(/^(?:[^/](?:.*[^/])?)?$/, {
        message:
          "'path' must be a valid relative path (no leading or trailing slash).",
      })
      .refine(isSafeGitPath, {
        message: "'path' cannot escape the repository root.",
      }),
    large: z.boolean().optional(),
    create: z
      .object({ label: z.string().trim().min(1) })
      .strict()
      .optional(),
    operations: z.union([ContentOperationsSchema, z.literal(false)]).optional(),
    filename: FilenameConfigurationSchema.optional().nullable(),
    exclude: z
      .array(
        z.string({
          message: "Entries in the 'exclude' array must be strings.",
        }),
        {
          message: "'exclude' must be an array of strings.",
        },
      )
      .optional(),
    view: z
      .object(
        {
          layout: z
            .enum(['tree', 'list'], {
              message: "'layout' must be either 'tree' or 'list'.",
            })
            .optional(),
          checkChildren: z.boolean().optional(),
          foldersFirst: z
            .boolean({
              message: "'foldersFirst' must be a boolean.",
            })
            .optional()
            .nullable(),
          node: z
            .union(
              [
                z.object(
                  {
                    filename: z.string({
                      error: (issue) =>
                        issue.input === undefined
                          ? "'filename' is required."
                          : "'filename' must be a string.",
                    }),
                    hideDirs: z
                      .enum(['all', 'nodes', 'others'], {
                        message:
                          "'hideDirs' must be one of 'nodes', 'others', or 'all'.",
                      })
                      .optional(),
                  },
                  {
                    message:
                      "'node' must contain 'filename' and optionally 'hideDirs'.",
                  },
                ),
                z.string({
                  message:
                    "'node' must be a string or an object with 'filename' and optionally 'hideDirs' attributes.",
                }),
              ],
              {
                message:
                  "'node' must be a string or an object with 'filename' and 'hideDirs'.",
              },
            )
            .optional(),
          fields: z
            .array(
              z.string({
                message: "Entries in the 'fields' array must be strings.",
              }),
              {
                message: "'fields' must be an array of strings.",
              },
            )
            .optional(),
          primary: z
            .string({
              message: "'primary' must be a string.",
            })
            .optional()
            .nullable(),
          sort: z
            .array(
              z.string({
                message: "Entries in the 'sort' array must be strings.",
              }),
              {
                message: "'sort' must be an array of strings.",
              },
            )
            .optional(),
          search: z
            .array(
              z.string({
                message: "Entries in the 'search' array must be strings.",
              }),
              {
                message: "'search' must be an array of strings.",
              },
            )
            .optional(),
          default: z
            .object(
              {
                search: z
                  .string({
                    message: "'search' must be a string.",
                  })
                  .optional()
                  .nullable(),
                sort: z
                  .string({
                    message: "'sort' must be a string.",
                  })
                  .optional()
                  .nullable(),
                order: z
                  .enum(['asc', 'desc'], {
                    message: "'order' must be either 'asc' or 'desc'.",
                  })
                  .optional()
                  .nullable(),
              },
              {
                message:
                  "'default' must be an object with 'search', 'sort' and 'order' attributes.",
              },
            )
            .strict()
            .optional()
            .nullable(),
        },
        {
          message:
            "'view' must be an object with 'fields', 'primary', 'sort', 'search' and 'default' attributes.",
        },
      )
      .strict()
      .optional()
      .nullable(),
    format: z
      .enum(
        [
          'yaml-frontmatter',
          'json-frontmatter',
          'toml-frontmatter',
          'yaml',
          'json',
          'toml',
          'datagrid',
          'code',
          'raw',
        ],
        {
          message:
            "'format' must be 'yaml-frontmatter', 'json-frontmatter', 'tom-frontmatter', 'yaml', 'json', 'toml', 'datagrid', 'code' or 'raw'.",
        },
      )
      .optional()
      .nullable(),
    delimiters: z
      .union([
        z
          .array(
            z.string({
              message: 'Delimiters must be strings',
            }),
          )
          .length(2, "'delimiters' must contain exactly two string values."),
        z.string({
          message: "'delimiters' must be a string or array of 2 strings.",
        }),
      ])
      .optional(),
    i18n: ContentI18nSchema.optional(),
    localized: z.boolean().optional(),
    subfolders: z
      .boolean({
        message: "'subfolders' must be a boolean.",
      })
      .optional()
      .nullable(),
    fields: z
      .array(generateFieldObjectSchema(), {
        message: "'fields' must be an array of field definitions.",
      })
      .optional(),
    list: ListSchema.optional(),
    commit: z
      .object(
        {
          templates: CommitTemplatesSchema.optional(),
          allowCustomMessage: z.boolean().optional(),
          identity: CommitIdentitySchema.optional(),
        },
        {
          message: "'commit' must be an object.",
        },
      )
      .optional(),
    actions: z
      .array(ActionSchema, {
        message: "'actions' must be an array of action definitions.",
      })
      .optional(),
  })
  .strict()
  .superRefine(({ type, create, large, filename, subfolders }, ctx) => {
    if (large !== undefined && type !== 'collection')
      ctx.addIssue({
        code: 'custom',
        path: ['large'],
        message: "'large' is only supported on collections.",
      })
    if (create && type !== 'collection')
      ctx.addIssue({
        code: 'custom',
        path: ['create'],
        message: "'create' is only supported on collections.",
      })
    if (type !== 'collection' || filename == null) return
    const template = typeof filename === 'string' ? filename : filename.template
    const issue = filenamePathIssue(
      filenameTemplatePath(template),
      subfolders !== false,
    )
    if (issue)
      ctx.addIssue({
        code: 'custom',
        message: issue,
        path:
          typeof filename === 'string'
            ? ['filename']
            : ['filename', 'template'],
      })
  })

const ContentGroupSchema: z.ZodType = z.lazy(() =>
  z
    .object({
      name: z
        .string({
          error: (issue) =>
            issue.input === undefined
              ? "'name' is required."
              : "'name' must be a string.",
        })
        .regex(/^[a-zA-Z0-9-_]+$/, {
          message: "'name' must be alphanumeric with dashes and underscores.",
        }),
      label: z.string().optional(),
      description: z.string().optional().nullable(),
      type: z.literal('group', {
        error: "'type' must be 'group'.",
      }),
      items: z.array(ContentObjectSchema, {
        message: "'items' must be an array of content entries.",
      }),
    })
    .strict(),
)

const ContentObjectSchema: z.ZodType = z.lazy(() =>
  z.union([ContentLeafSchema, ContentGroupSchema]),
)

// Plugins can add, replace, or remove media properties. Core identity and path properties remain fixed.
// Contributions are composed once per deployment and shared by browser and server.
export function createMediaConfigurationShape(
  contributions: readonly {
    id: string
    configurationSchema?: ConfigurationSchemaContribution
  }[] = [],
) {
  const shape: Record<string, z.ZodType> = { ...MediaConfigObject.shape }
  const touched = new Set<string>()
  for (const { id, configurationSchema } of contributions) {
    if (!configurationSchema) continue
    if (
      !isRecord(configurationSchema) ||
      Object.keys(configurationSchema).some((key) => key !== 'media') ||
      (configurationSchema.media !== undefined &&
        !isRecord(configurationSchema.media))
    )
      throw new Error(
        `Invalid configuration schema contribution in plugin ${id}`,
      )
    for (const [name, change] of Object.entries(
      configurationSchema.media ?? {},
    )) {
      if (
        !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(name) ||
        !isRecord(change) ||
        !['add', 'replace', 'remove'].includes(String(change.action))
      )
        throw new Error(`Invalid media property ${name} in plugin ${id}`)
      if (['name', 'input', 'output'].includes(name))
        throw new Error(
          `Media property ${name} is required by core and cannot be modified`,
        )
      if (touched.has(name))
        throw new Error(`Conflicting media property ${name}`)
      touched.add(name)
      const exists = Object.hasOwn(shape, name)
      if (change.action === 'add' ? exists : !exists)
        throw new Error(`Cannot ${change.action} media property ${name}`)
      if (change.action === 'remove') {
        delete shape[name]
      } else {
        if (typeof change.schema !== 'function')
          throw new Error(`Invalid schema for media property ${name}`)
        const value = change.schema(z)
        if (!(value instanceof z.ZodType))
          throw new Error(`Invalid schema for media property ${name}`)
        shape[name] = value
      }
    }
  }
  return shape
}

export function createConfigurationSchema(
  contributions: readonly {
    id: string
    configurationSchema?: ConfigurationSchemaContribution
  }[] = [],
  shape = createMediaConfigurationShape(contributions),
) {
  // Preserve the core compile-time shape; plugin changes are checked at runtime.
  const mediaConfig = z.object(shape).strict() as typeof MediaConfigObject
  // Named media configuration schema (for array entries)
  const NamedMediaConfig = mediaConfig.extend({
    name: z.string({
      error: (issue) =>
        issue.input === undefined
          ? "'name' is required for media configurations in array format."
          : "'name' must be a string.",
    }),
  })

  // Media schema
  const MediaSchema = z.union([
    z
      .string()
      .regex(/^(?:[^/](?:.*[^/])?)?$/, {
        message:
          "'media' must be a valid relative path (no leading or trailing slash).",
      })
      .refine(isSafeGitPath, {
        message: "'media' cannot escape the repository root.",
      }),
    mediaConfig,
    z.array(NamedMediaConfig, {
      message:
        "'media' must be a string, an object, or an array of named media configurations.",
    }),
  ])

  const shapeSchema = z
    .object({
      hide: z
        .boolean({
          message: "'hide' must be a boolean.",
        })
        .optional(),
      i18n: RepositoryI18nSchema.optional(),
      media: MediaSchema.optional(),
      content: z
        .array(ContentObjectSchema, {
          message:
            "'content' must be an array of objects with at least one entry.",
        })
        .optional(),
      components: z
        .record(
          z.string().regex(/^[a-zA-Z0-9-_]+$/, {
            message:
              'Component key must be alphanumeric with dashes and underscores.',
          }),
          generateFieldObjectSchema(true),
        )
        .optional(),
      actions: z
        .array(ActionSchema, {
          message: "'actions' must be an array of action definitions.",
        })
        .optional(),
      settings: z
        .union([
          z
            .object(
              {
                site: SiteSettings.optional(),
                cache: z
                  .boolean({ message: "'cache' must be a boolean." })
                  .optional(),
                config: z
                  .boolean({
                    message: "'config' must be a boolean.",
                  })
                  .optional(),
                hide: z
                  .boolean({
                    message: "'hide' must be a boolean.",
                  })
                  .optional(),
                content: z
                  .object(
                    {
                      merge: z
                        .boolean({
                          message: "'merge' must be a boolean.",
                        })
                        .optional(),
                    },
                    {
                      message: "'content' must be an object.",
                    },
                  )
                  .optional(),
                commit: z
                  .object(
                    {
                      templates: CommitTemplatesSchema.optional(),
                      allowCustomMessage: z.boolean().optional(),
                      identity: CommitIdentitySchema.optional(),
                    },
                    {
                      message: "'commit' must be an object.",
                    },
                  )
                  .optional(),
              },
              {
                message: "'settings' must be an object.",
              },
            )
            .strict()
            .optional(),
          z.boolean({
            message: "'settings' must be a boolean or an object.",
          }),
        ])
        .optional(),
    })
    .strict()
    .superRefine((data, ctx) => {
      const nameIssues = configurationNameIssues(data)
      for (const issue of nameIssues) ctx.addIssue({ code: 'custom', ...issue })
      data.actions?.forEach((action, index) => {
        if (
          action.scope &&
          action.scope !== 'sidebar' &&
          action.scope !== 'overview'
        )
          ctx.addIssue({
            code: 'custom',
            message:
              "Top-level actions may only use a 'scope' of 'sidebar' or 'overview'.",
            path: ['actions', index, 'scope'],
          })
      })
      const validateContentItem = (
        item: unknown,
        path: (string | number)[],
      ) => {
        if (!isRecord(item)) return

        if (item.type === 'group') {
          if (Array.isArray(item.items)) {
            item.items.forEach((child: unknown, index: number) =>
              validateContentItem(child, [...path, 'items', index]),
            )
          }
          return
        }

        const actions = Array.isArray(item.actions) ? item.actions : []
        actions.forEach((action: unknown, actionIndex: number) => {
          if (!isRecord(action)) return
          if (
            item.type === 'collection' &&
            action.scope !== 'collection' &&
            action.scope !== 'entry'
          ) {
            ctx.addIssue({
              code: 'custom',
              message:
                "Collection actions must define a 'scope' of 'collection' or 'entry'.",
              path: [...path, 'actions', actionIndex, 'scope'],
            })
          }

          if (item.type === 'file' && action.scope != null) {
            ctx.addIssue({
              code: 'custom',
              message: "File actions cannot define a 'scope'.",
              path: [...path, 'actions', actionIndex, 'scope'],
            })
          }
        })
      }

      const content = data.content
      if (Array.isArray(content))
        content.forEach((item, index) =>
          validateContentItem(item, ['content', index]),
        )
      const media = Array.isArray(data.media) ? data.media : [data.media]
      media.forEach((item, index) => {
        if (!isRecord(item) || !Array.isArray(item.actions)) return
        item.actions.forEach((action: unknown, actionIndex: number) => {
          if (
            isRecord(action) &&
            (action.scope === 'sidebar' || action.scope === 'overview')
          )
            ctx.addIssue({
              code: 'custom',
              message:
                "Media actions cannot use a 'scope' of 'sidebar' or 'overview'.",
              path: [
                'media',
                ...(Array.isArray(data.media) ? [index] : []),
                'actions',
                actionIndex,
                'scope',
              ],
            })
        })
      })
    })
    .nullable()

  const schema = shapeSchema.superRefine((data, ctx) => {
    if (configurationNameIssues(data).length) return
    const issue = configurationLocalizationIssue(data)
    if (issue) ctx.addIssue(issue)
  })
  configurationShapeSchemas.set(schema, shapeSchema)
  return schema
}

const ConfigurationSchema = createConfigurationSchema()
export const DeploymentMediaConfigurationShape = createMediaConfigurationShape(
  clientDeployment.plugins,
)
export const DeploymentConfigurationSchema = createConfigurationSchema(
  [],
  DeploymentMediaConfigurationShape,
)
export { ConfigurationSchema }
