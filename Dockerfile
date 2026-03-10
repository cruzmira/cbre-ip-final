FROM node:20-slim

WORKDIR /usr/src/app

# Copy dependency manifests
COPY package*.json ./

# Install dependencies strictly from lockfile
# Note: we need devDependencies for 'vite build' so we don't use --production here
RUN npm ci

# Copy application code
COPY . .

# Build the client app
RUN npm run build

# Remove devDependencies to shrink image (optional, but good practice if possible)
# RUN npm prune --production

# Run the web service
ENV NODE_ENV=production
CMD [ "npm", "start" ]
