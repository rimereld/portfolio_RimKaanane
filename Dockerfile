# 1) Angular
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npx ng build

# 2) Spring Boot, with the Angular build as static content
FROM maven:3.9-eclipse-temurin-21 AS api
WORKDIR /api
COPY backend/pom.xml ./
RUN mvn -q dependency:go-offline
COPY backend/src ./src
COPY --from=web /web/dist/frontend/browser/ ./src/main/resources/static/
RUN mvn -q -DskipTests package

# 3) Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=api /api/target/portfolio-1.0.0.jar app.jar
# Contact messages live in /app/data: attach a persistent volume there (Railway: Volumes -> mount path /app/data).
# (No VOLUME line: Railway rejects it; the platform volume replaces it.)
RUN mkdir -p /app/data
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
