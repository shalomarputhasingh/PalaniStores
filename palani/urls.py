from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path
from django.views.generic import RedirectView
from shop import views

urlpatterns = [
    path('favicon.ico', RedirectView.as_view(url='/static/mark.svg')),
    path('', views.home, name='home'),
    path('checkout/', views.checkout, name='checkout'),
    path('admin/', admin.site.urls),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
