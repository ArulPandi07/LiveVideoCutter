# Build stage
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY LiveVideoCutter.csproj ./
RUN dotnet restore LiveVideoCutter.csproj

COPY . ./
RUN dotnet publish LiveVideoCutter.csproj -c Release -o /app/publish /p:UseAppHost=false

# Runtime stage
FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
WORKDIR /app

# Install FFmpeg, Python3, Node.js, and yt-dlp (zero commercial SDKs)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    nodejs \
    curl \
    ca-certificates \
    && curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
    && chmod a+rx /usr/local/bin/yt-dlp \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/publish ./

# Ensure writable working directories for non-root cloud containers (e.g. Hugging Face Spaces)
RUN mkdir -p /app/CapturedVideos && chmod -R 777 /app

# Clear default ASP.NET 8080 binding so PORT env var controls listening port
ENV ASPNETCORE_HTTP_PORTS=""
ENV ASPNETCORE_ENVIRONMENT=Production
ENV PORT=7860

EXPOSE 7860
ENTRYPOINT ["dotnet", "LiveVideoCutter.dll"]
