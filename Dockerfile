FROM node:24-alpine
WORKDIR /app
COPY package.json start.mjs ./
COPY backend ./backend
COPY frontend ./frontend
ENV PORT=3000
EXPOSE 3000
CMD ["node", "start.mjs"]
