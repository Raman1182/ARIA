FROM node:20

# Install Playwright dependencies
RUN npx -y playwright install-deps
RUN npx -y playwright install chromium

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
