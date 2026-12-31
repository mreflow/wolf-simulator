import { defineConfig } from 'vite'

// Cache the renderer and math/scene graph separately from the game code.
export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three\/build\/three\.core\.js$/ },
            {
              name: 'three-renderer',
              test: /three\/build\/three\.module\.js$/,
            },
            {
              name: 'wildlife-models',
              test: /src\/wildlife\/(bear|deer|hare|hound|hunter|kangaroo|moonwalker|sculpt|wolf)\.js$/,
            },
          ],
        },
      },
    },
  },
})
