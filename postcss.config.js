const path = require('path');

// Absolute config path so Tailwind works no matter which folder `next` is started from.
module.exports = {
  plugins: {
    tailwindcss: { config: path.join(__dirname, 'tailwind.config.ts') },
    autoprefixer: {},
  },
};
