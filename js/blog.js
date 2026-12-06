(function(){
  const list = document.getElementById('blog-list');
  const mediaList = document.getElementById('media-posts');

  function extractYouTubeId(url){
    if(!url) return null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  }

  function renderPosts(posts){
    if(!list) return;
    list.innerHTML = '';
    posts.sort((a,b)=>new Date(b.date)-new Date(a.date)).forEach(p=>{
      const el = document.createElement('article');
      el.className = 'card';
      el.innerHTML = '<h3>'+p.title+'</h3>'+
        '<div class="muted">'+ new Date(p.date).toLocaleDateString() +'</div>'+
        '<p>'+p.excerpt+'</p>'+
        '<details><summary>Read more</summary><p class="muted">'+ p.content +'</p></details>';
      list.appendChild(el);
    });
  }

  function renderMedia(mediaPosts){
    if(!mediaList) return;
    mediaList.innerHTML = '';

    if(!mediaPosts.length){
      mediaList.innerHTML = '<p class="muted" style="text-align:center;padding:40px">No media posts yet. Check back soon!</p>';
      return;
    }

    mediaPosts.sort((a,b)=>new Date(b.date || b.added || 0)-new Date(a.date || a.added || 0)).forEach(post=>{
      const card = document.createElement('article');
      card.className = 'media-card';

      let embedHTML = '';
      let title = post.title || 'Media Post';
      let description = post.description || post.caption || '';
      let date = post.date || post.added || '';

      if(post.type === 'youtube' || post.youtube){
        const videoId = post.youtube || extractYouTubeId(post.url || post.embed);
        if(videoId){
          embedHTML = `<div class="media-embed">
              <iframe src="https://www.youtube.com/embed/${videoId}"
                frameborder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowfullscreen>
              </iframe>
            </div>`;
        } else if(post.url){
          embedHTML = `<div style="padding:60px 40px;text-align:center;background:linear-gradient(135deg,var(--color-primary),var(--color-olive));border-radius:14px;">
              <div style="color:#fff;margin-bottom:20px;font-size:48px;">▶</div>
              <a href="${post.url}" target="_blank" rel="noopener noreferrer" class="cta" style="background:#fff;color:var(--color-primary);display:inline-block;">Visit Our YouTube Channel</a>
            </div>`;
        }
      } else if(post.type === 'social' || post.instagram || post.facebook || post.twitter || post.platform === 'TikTok' || post.type === 'tiktok' || post.type === 'instagram' || post.type === 'facebook' || post.type === 'twitter'){
        const embedCode = post.embed || post.iframe || '';
        if(embedCode){
          embedHTML = `<div class="social-embed">${embedCode}</div>`;
        } else if(post.url){
          const platformName = post.platform || post.type || 'Social Media';
          const platformIcon = (platformName + '').toLowerCase().includes('tiktok') ? '🎵' : '📱';
          embedHTML = `<div style="padding:60px 40px;text-align:center;background:linear-gradient(135deg,var(--color-secondary),var(--color-accent));border-radius:14px;">
              <div style="color:#fff;margin-bottom:20px;font-size:48px;">${platformIcon}</div>
              <a href="${post.url}" target="_blank" rel="noopener noreferrer" class="cta" style="background:#fff;color:var(--color-olive);display:inline-block;">Follow us on ${platformName}</a>
            </div>`;
        }
      } else if(post.embed){
        embedHTML = `<div class="media-embed">${post.embed}</div>`;
      }

      card.innerHTML = embedHTML +
        `<div class="media-content">
            <h3>${title}</h3>
            ${date ? `<div class="muted">${new Date(date).toLocaleDateString()}</div>` : ''}
            ${description ? `<p class="muted">${description}</p>` : ''}
          </div>`;

      mediaList.appendChild(card);
    });
  }

  function load(){
    if(!window.ContentStore){
      // Fallback if scripts failed to load
      fetch('data/blog.json').then(r=>r.json()).then(data=>{
        const posts = Array.isArray(data) ? data : (data.posts || []);
        const media = Array.isArray(data) ? [] : (data.media || []);
        renderPosts(posts);
        renderMedia(media);
      });
      return;
    }

    ContentStore.loadAll(true).then(data=>{
      renderPosts(data.blog.posts || []);
      renderMedia(data.blog.media || []);
    }).catch(()=>{
      if(mediaList){
        mediaList.innerHTML = '<p class="muted" style="text-align:center;padding:40px">No media posts available.</p>';
      }
    });
  }

  load();
})();
