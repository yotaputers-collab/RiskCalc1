# Build stage
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Production stage
FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/package*.json ./
RUN npm install --production
COPY --from=builder /app/dist ./dist

# Set environment variables
ENV NODE_ENV=production
ENV VITE_API_URL=http://localhost:3000

# Expose port
EXPOSE 5173

# Run the application
CMD ["npm", "run", "preview"]